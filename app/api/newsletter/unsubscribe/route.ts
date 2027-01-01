import type { NextRequest, NextResponse } from 'next/server';
import {
  extractFormToken,
  htmlMessageResponse,
  rateLimitHtmlResponse,
  renderConfirmationForm,
  serverErrorHtmlResponse,
  serviceUnavailableHtmlResponse,
} from '@/lib/api/confirmation-page';
import { prisma } from '@/lib/db/prisma';
import { getApiTranslator } from '@/lib/i18n/api-translator';
import { logger } from '@/lib/monitoring/logger';
import { getClientIdentifier, unsubscribeRateLimiter } from '@/lib/rate-limit/redis';
import { safeRateLimit } from '@/lib/rate-limit/safe-limit';
import { parseUnsubscribeToken, verifyUnsubscribeToken } from '@/lib/security/tokens';

const NAMESPACE = 'NewsletterUnsubscribePage';

type Translator = ReturnType<typeof getApiTranslator>;

async function checkRateLimit(
  request: NextRequest,
  t: Translator
): Promise<{ clientId: string; blockedResponse?: NextResponse }> {
  const clientId = getClientIdentifier(request);
  const limit = await safeRateLimit(unsubscribeRateLimiter, clientId, {
    mode: 'fail-closed',
    context: 'api/newsletter/unsubscribe',
  });

  if (limit.unavailable) {
    return { clientId, blockedResponse: serviceUnavailableHtmlResponse() };
  }

  if (!limit.success) {
    logger.warn('Unsubscribe rate limit exceeded', { ip: clientId });
    return {
      clientId,
      blockedResponse: rateLimitHtmlResponse(
        t('rateLimitTitle'),
        t('rateLimitHeading'),
        t('rateLimitBody'),
        { href: '/', label: t('backHome') }
      ),
    };
  }

  return { clientId };
}

async function findByToken(token: string) {
  const parsed = parseUnsubscribeToken(token);
  if (parsed) {
    const subscriber = await prisma.subscriber.findUnique({
      where: { id: parsed.subscriberId },
    });
    if (!subscriber || !verifyUnsubscribeToken(subscriber.id, subscriber.unsubToken, parsed.mac)) {
      return null;
    }
    return subscriber;
  }

  // Backward compatibility for legacy unsubscribe links sent before HMAC signing
  return prisma.subscriber.findUnique({ where: { unsubToken: token } });
}

type Subscriber = NonNullable<Awaited<ReturnType<typeof findByToken>>>;

function resolveState(
  subscriber: Subscriber | null
):
  | { kind: 'not-found' }
  | { kind: 'already-unsubscribed' }
  | { kind: 'confirmable'; subscriber: Subscriber } {
  if (!subscriber) return { kind: 'not-found' };
  if (subscriber.status === 'UNSUBSCRIBED') return { kind: 'already-unsubscribed' };
  return { kind: 'confirmable', subscriber };
}

function statePageResponse(t: Translator, state: ReturnType<typeof resolveState>): NextResponse {
  if (state.kind === 'not-found') {
    return htmlMessageResponse({
      title: t('notFoundTitle'),
      heading: t('notFoundHeading'),
      headingColor: '#EF4444',
      bodyHtml: `<p>${t('notFoundBody')}</p>`,
      link: { href: '/', label: t('backHome') },
      status: 404,
    });
  }

  return htmlMessageResponse({
    title: t('alreadyTitle'),
    heading: t('alreadyHeading'),
    headingColor: '#F59E0B',
    bodyHtml: `<p>${t('alreadyBody')}</p>`,
    link: { href: '/newsletter', label: t('resubscribeLink') },
    status: 200,
  });
}

function invalidTokenResponse(t: Translator): NextResponse {
  return htmlMessageResponse({
    title: t('invalidTitle'),
    heading: t('invalidHeading'),
    headingColor: '#EF4444',
    bodyHtml: `<p>${t('invalidBody')}</p>`,
    link: { href: '/', label: t('backHome') },
    status: 400,
  });
}

/**
 * GET renders a confirmation page ONLY without side effects.
 */
export async function GET(request: NextRequest) {
  const t = getApiTranslator(request, NAMESPACE);

  try {
    const { blockedResponse } = await checkRateLimit(request, t);
    if (blockedResponse) {
      return blockedResponse;
    }

    const token = request.nextUrl.searchParams.get('token');
    if (!token) {
      return invalidTokenResponse(t);
    }

    const state = resolveState(await findByToken(token));
    if (state.kind !== 'confirmable') {
      return statePageResponse(t, state);
    }

    return renderConfirmationForm({
      title: t('confirmTitle'),
      heading: t('confirmHeading'),
      bodyHtml: `<p>${t('confirmBody')}</p>`,
      action: '/api/newsletter/unsubscribe',
      token,
      buttonLabel: t('confirmButton'),
      disclaimer: t('confirmDisclaimer'),
    });
  } catch (error) {
    logger.error('Newsletter unsubscribe failed', error as Error, {
      path: '/api/newsletter/unsubscribe',
      method: 'GET',
    });
    return serverErrorHtmlResponse(
      t('errorTitle'),
      t('errorHeading'),
      t('errorBody'),
      t('errorRetry'),
      { href: '/', label: t('backHome') }
    );
  }
}

/**
 * POST atomically transitions to UNSUBSCRIBED inside $transaction and records ConsentLog.
 */
export async function POST(request: NextRequest) {
  const t = getApiTranslator(request, NAMESPACE);

  try {
    const { clientId, blockedResponse } = await checkRateLimit(request, t);
    if (blockedResponse) {
      return blockedResponse;
    }

    const token = await extractFormToken(request);
    if (!token) {
      return invalidTokenResponse(t);
    }

    const state = resolveState(await findByToken(token));
    if (state.kind !== 'confirmable') {
      return statePageResponse(t, state);
    }

    const { subscriber } = state;
    const ipAddress = clientId === 'unknown' ? null : clientId;
    const userAgent = request.headers.get('user-agent') ?? null;
    const now = new Date();

    const { unsubscribed } = await prisma.$transaction(async (tx) => {
      const isSuppressed = subscriber.status === 'BOUNCED' || subscriber.status === 'COMPLAINED';
      const { count } = await tx.subscriber.updateMany({
        where: isSuppressed
          ? { id: subscriber.id, status: { in: ['BOUNCED', 'COMPLAINED'] } }
          : { id: subscriber.id, status: { in: ['PENDING', 'ACTIVE'] } },
        data: {
          ...(isSuppressed ? {} : { status: 'UNSUBSCRIBED', unsubscribedAt: now }),
          consentGiven: false,
          allowMarketing: false,
          consentDate: now,
          confirmToken: null,
          confirmTokenExp: null,
        },
      });

      if (count === 0) {
        return { unsubscribed: false };
      }

      await tx.consentLog.create({
        data: {
          email: subscriber.email,
          consentType: 'NEWSLETTER',
          consentGiven: false,
          ipAddress,
          userAgent,
          version: subscriber.consentVersion ?? '1.0',
        },
      });

      return { unsubscribed: true };
    });

    if (!unsubscribed) {
      return statePageResponse(t, { kind: 'already-unsubscribed' });
    }

    logger.info('Newsletter unsubscribe confirmed', { email: subscriber.email });

    return htmlMessageResponse({
      title: t('successTitle'),
      heading: t('successHeading'),
      headingColor: '#10B981',
      bodyHtml: `<p>${t('successBody')}</p><p>${t('successFarewell')}</p>`,
      link: { href: '/newsletter', label: t('resubscribeLink'), asButton: true },
      status: 200,
    });
  } catch (error) {
    logger.error('Newsletter unsubscribe failed', error as Error, {
      path: '/api/newsletter/unsubscribe',
      method: 'POST',
    });
    return serverErrorHtmlResponse(
      t('errorTitle'),
      t('errorHeading'),
      t('errorBody'),
      t('errorRetry'),
      { href: '/', label: t('backHome') }
    );
  }
}
