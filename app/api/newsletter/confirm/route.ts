import type { NextRequest, NextResponse } from 'next/server';
import {
  extractFormPayload,
  HTML_HEADERS,
  htmlMessageResponse,
  htmlResponse,
  rateLimitHtmlResponse,
  renderConfirmationForm,
  serverErrorHtmlResponse,
  serviceUnavailableHtmlResponse,
} from '@/lib/api/confirmation-page';
import { getSiteUrl } from '@/lib/config/site-url';
import { prisma } from '@/lib/db/prisma';
import { RESEND_TIMEOUT_MS } from '@/lib/email/constants';
import { emailConfig, resend } from '@/lib/email/resend';
import NewsletterWelcome from '@/lib/email/templates/NewsletterWelcome';
import {
  type ApiTranslator,
  getApiTranslationContext,
  type SupportedApiLocale,
} from '@/lib/i18n/api-translator';
import { logger } from '@/lib/monitoring/logger';
import { confirmRateLimiter, getClientIdentifier } from '@/lib/rate-limit/redis';
import { safeRateLimit } from '@/lib/rate-limit/safe-limit';
import { buildUnsubscribeToken, hashToken } from '@/lib/security/tokens';
import { localizedPath } from '@/lib/seo/locale-url';

const NAMESPACE = 'NewsletterConfirmPage';

type Translator = ApiTranslator;

async function checkRateLimit(
  request: NextRequest,
  t: Translator,
  locale: SupportedApiLocale
): Promise<{ clientId: string; blockedResponse?: NextResponse }> {
  const clientId = getClientIdentifier(request);
  const limit = await safeRateLimit(confirmRateLimiter, clientId, {
    mode: 'fail-closed',
    context: 'api/newsletter/confirm',
  });

  if (limit.unavailable) {
    return { clientId, blockedResponse: serviceUnavailableHtmlResponse(undefined, locale) };
  }

  if (!limit.success) {
    logger.warn('Newsletter confirm rate limit exceeded', { ip: clientId });
    return {
      clientId,
      blockedResponse: rateLimitHtmlResponse(
        t('rateLimitTitle'),
        t('rateLimitHeading'),
        t('rateLimitBody'),
        { href: localizedPath('/', locale), label: t('backHome') },
        undefined,
        locale
      ),
    };
  }

  return { clientId };
}

type Subscriber = NonNullable<Awaited<ReturnType<typeof findByToken>>>;

const SHA256_HEX = /^[a-f0-9]{64}$/i;

function findByToken(token: string) {
  const digest = hashToken(token);
  const candidates = SHA256_HEX.test(token) ? [digest] : [digest, token];
  return prisma.subscriber.findFirst({
    where: {
      confirmToken: {
        in: candidates,
      },
    },
  });
}

function isExpired(subscriber: Subscriber): boolean {
  return Boolean(subscriber.confirmTokenExp && subscriber.confirmTokenExp < new Date());
}

/**
 * Resolve the subscriber state for a token. Only strictly PENDING subscribers
 * with an unexpired token can confirm. UNSUBSCRIBED/BOUNCED/COMPLAINED states
 * cannot be mistakenly treated as confirmable or active.
 */
function resolveState(
  subscriber: Subscriber | null
):
  | { kind: 'not-found' }
  | { kind: 'expired' }
  | { kind: 'already-active' }
  | { kind: 'confirmable'; subscriber: Subscriber } {
  if (!subscriber) return { kind: 'not-found' };
  if (subscriber.status === 'ACTIVE') return { kind: 'already-active' };
  if (subscriber.status !== 'PENDING') return { kind: 'not-found' };
  if (isExpired(subscriber)) return { kind: 'expired' };
  return { kind: 'confirmable', subscriber };
}

function statePageResponse(
  t: Translator,
  state: ReturnType<typeof resolveState>,
  locale: SupportedApiLocale
): NextResponse {
  if (state.kind === 'not-found') {
    return htmlMessageResponse({
      title: t('notFoundTitle'),
      heading: t('notFoundHeading'),
      headingColor: '#EF4444',
      bodyHtml: `<p>${t('notFoundBody')}</p>`,
      link: { href: localizedPath('/', locale), label: t('backHome') },
      status: 404,
      lang: locale,
    });
  }

  if (state.kind === 'expired') {
    return htmlMessageResponse({
      title: t('expiredTitle'),
      heading: t('expiredHeading'),
      headingColor: '#F59E0B',
      bodyHtml: `<p>${t('expiredBody')}</p><p>${t('expiredResubscribe')}</p>`,
      link: { href: localizedPath('/newsletter', locale), label: t('resubscribeLink') },
      status: 410,
      lang: locale,
    });
  }

  return htmlMessageResponse({
    title: t('alreadyTitle'),
    heading: t('alreadyHeading'),
    headingColor: '#10B981',
    bodyHtml: `<p>${t('alreadyBody')}</p>`,
    link: { href: localizedPath('/', locale), label: t('backHome') },
    status: 200,
    lang: locale,
  });
}

function invalidTokenResponse(t: Translator, locale: SupportedApiLocale): NextResponse {
  return htmlMessageResponse({
    title: t('invalidTitle'),
    heading: t('invalidHeading'),
    headingColor: '#EF4444',
    bodyHtml: `<p>${t('invalidBody')}</p>`,
    link: { href: localizedPath('/', locale), label: t('backHome') },
    status: 400,
    lang: locale,
  });
}

/**
 * GET renders a confirmation page ONLY without side effects.
 */
export async function GET(request: NextRequest) {
  const { locale, t } = getApiTranslationContext(request, NAMESPACE);

  try {
    const { blockedResponse } = await checkRateLimit(request, t, locale);
    if (blockedResponse) {
      return blockedResponse;
    }

    const token = request.nextUrl.searchParams.get('token');
    if (!token) {
      logger.warn('Newsletter confirmation attempted without token');
      return invalidTokenResponse(t, locale);
    }

    const state = resolveState(await findByToken(token));
    if (state.kind !== 'confirmable') {
      if (state.kind === 'not-found') {
        logger.warn('Newsletter confirmation with invalid token');
      }
      return statePageResponse(t, state, locale);
    }

    return renderConfirmationForm({
      title: t('confirmTitle'),
      heading: t('confirmHeading'),
      bodyHtml: `<p>${t('confirmBody')}</p>`,
      action: '/api/newsletter/confirm',
      token,
      buttonLabel: t('confirmButton'),
      disclaimer: t('confirmDisclaimer'),
      lang: locale,
    });
  } catch (error) {
    logger.error('Unexpected error in newsletter confirmation', error as Error, {
      path: '/api/newsletter/confirm',
      method: 'GET',
    });
    return serverErrorHtmlResponse(
      t('errorTitle'),
      t('errorHeading'),
      t('errorBody'),
      t('errorRetry'),
      { href: localizedPath('/', locale), label: t('backHome') },
      undefined,
      locale
    );
  }
}

/**
 * POST atomically transitions PENDING -> ACTIVE inside $transaction, clears
 * single-use confirmToken, records ConsentLog, and sends welcome email.
 */
export async function POST(request: NextRequest) {
  const { token, locale: formLocale } = await extractFormPayload(request);
  const { locale, t } = getApiTranslationContext(request, NAMESPACE, formLocale);

  try {
    const { clientId, blockedResponse } = await checkRateLimit(request, t, locale);
    if (blockedResponse) {
      return blockedResponse;
    }

    if (!token) {
      return invalidTokenResponse(t, locale);
    }

    const state = resolveState(await findByToken(token));
    if (state.kind !== 'confirmable') {
      return statePageResponse(t, state, locale);
    }

    const { subscriber } = state;
    const ipAddress = clientId === 'unknown' ? null : clientId;
    const userAgent = request.headers.get('user-agent') ?? null;
    const now = new Date();

    const { confirmed } = await prisma.$transaction(async (tx) => {
      const { count } = await tx.subscriber.updateMany({
        where: { id: subscriber.id, status: 'PENDING', confirmToken: subscriber.confirmToken },
        data: {
          status: 'ACTIVE',
          confirmedAt: now,
          consentGiven: true,
          consentDate: now,
          confirmToken: null,
          confirmTokenExp: null,
        },
      });

      if (count === 0) {
        return { confirmed: false };
      }

      await tx.consentLog.create({
        data: {
          email: subscriber.email,
          consentType: 'NEWSLETTER',
          consentGiven: true,
          ipAddress,
          userAgent,
          version: subscriber.consentVersion ?? '1.0',
        },
      });

      return { confirmed: true };
    });

    if (!confirmed) {
      return statePageResponse(t, { kind: 'already-active' }, locale);
    }

    logger.info('Newsletter subscription confirmed successfully', {
      email: subscriber.email,
    });

    const signedUnsub = buildUnsubscribeToken(subscriber.id, subscriber.unsubToken);
    const unsubscribeUrl = `${getSiteUrl()}/api/newsletter/unsubscribe?token=${encodeURIComponent(signedUnsub)}&locale=${locale}`;

    try {
      const sendResult = await resend.emails.send(
        {
          from: emailConfig.from,
          to: subscriber.email,
          subject: t('welcomeEmailSubject'),
          react: NewsletterWelcome({ unsubscribeUrl, locale }),
        },
        { signal: AbortSignal.timeout(RESEND_TIMEOUT_MS) }
      );
      if (sendResult.error) {
        logger.error('Failed to send welcome email', sendResult.error, {
          email: subscriber.email,
        });
      }
    } catch (emailError) {
      logger.error('Failed to send welcome email', emailError, {
        email: subscriber.email,
      });
    }

    return htmlResponse(
      `<h1 style="color: #10B981;">${t('successHeading')}</h1>
        <p>${t('successBody')}</p>
        <p>${t('successEmailSent')}</p>
        <a href="${localizedPath('/', locale)}" class="button">${t('backHome')}</a>`,
      { title: t('successTitle'), status: 200, headers: HTML_HEADERS, lang: locale }
    );
  } catch (error) {
    logger.error('Unexpected error in newsletter confirmation', error as Error, {
      path: '/api/newsletter/confirm',
      method: 'POST',
    });
    return serverErrorHtmlResponse(
      t('errorTitle'),
      t('errorHeading'),
      t('errorBody'),
      t('errorRetry'),
      { href: localizedPath('/', locale), label: t('backHome') },
      undefined,
      locale
    );
  }
}
