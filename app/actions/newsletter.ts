'use server';

import { nanoid } from 'nanoid';
import { headers } from 'next/headers';
import { getSiteUrl } from '@/lib/config/site-url';
import { prisma } from '@/lib/db/prisma';
import { RESEND_TIMEOUT_MS } from '@/lib/email/constants';
import { emailConfig, resend } from '@/lib/email/resend';
import NewsletterConfirm from '@/lib/email/templates/NewsletterConfirm';
import { logger } from '@/lib/monitoring/logger';
import { trackDatabaseQuery, trackEmailSend } from '@/lib/monitoring/performance';
import { getClientIdentifier, newsletterRateLimiter } from '@/lib/rate-limit/redis';
import { safeRateLimit } from '@/lib/rate-limit/safe-limit';
import { hashToken } from '@/lib/security/tokens';
import { newsletterSchema } from '@/lib/validations/newsletter';

// Mensaje único para cualquier intento de suscripción (nuevo, activo, pendiente o
// desuscripto): evita que las respuestas revelen si un email está suscrito.
const GENERIC_SUBSCRIBE_MESSAGE_KEY = 'toastSubscribe';

export type NewsletterActionResponse =
  { success: true; messageKey: string } | { success: false; errorKey: string };

type SubscriberRecord = NonNullable<Awaited<ReturnType<typeof prisma.subscriber.findUnique>>>;

function generateConfirmToken() {
  return {
    token: nanoid(32),
    expiry: new Date(Date.now() + 24 * 60 * 60 * 1000),
  };
}

function buildConfirmUrl(token: string, locale: 'es' | 'en'): string {
  return `${getSiteUrl()}/api/newsletter/confirm?token=${token}&locale=${locale}`;
}

async function sendConfirmationEmail(
  email: string,
  confirmUrl: string,
  locale: 'es' | 'en'
): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === 'production') {
      logger.error('RESEND_API_KEY not configured in production', undefined, { email });
      return false;
    }
    logger.warn('Skipping email send - RESEND_API_KEY not configured', {
      email,
      environment: process.env.NODE_ENV,
    });
    return true;
  }

  try {
    const result = await trackEmailSend('newsletter_confirm', () =>
      resend.emails.send(
        {
          from: emailConfig.from,
          to: email,
          subject: locale === 'en' ? 'Confirm your subscription' : 'Confirma tu suscripción',
          react: NewsletterConfirm({ confirmUrl, locale }),
        },
        { signal: AbortSignal.timeout(RESEND_TIMEOUT_MS) }
      )
    );

    if (result.error) {
      logger.error('Failed to send newsletter confirmation email', result.error, {
        email,
      });
      return false;
    }

    logger.info('Newsletter confirmation email sent successfully', {
      email,
      emailId: result.data?.id,
    });
    return true;
  } catch (error) {
    logger.error('Failed to send newsletter confirmation email', error as Error, { email });
    return false;
  }
}

async function handleExistingSubscriber(
  existing: SubscriberRecord,
  email: string,
  ipAddress: string | null,
  userAgent: string | null,
  locale: 'es' | 'en'
): Promise<NewsletterActionResponse | null> {
  if (existing.status === 'ACTIVE') {
    logger.info('Newsletter subscription attempt for active subscriber', { email });
    return { success: true, messageKey: GENERIC_SUBSCRIBE_MESSAGE_KEY };
  }

  if (existing.status === 'BOUNCED' || existing.status === 'COMPLAINED') {
    logger.warn('Newsletter subscription ignored for suppressed subscriber', {
      email,
      status: existing.status,
    });
    return { success: true, messageKey: GENERIC_SUBSCRIBE_MESSAGE_KEY };
  }

  if (existing.status === 'PENDING') {
    logger.info('Resending newsletter confirmation', { email });
    const { token: rawToken, expiry } = generateConfirmToken();

    await prisma.subscriber.update({
      where: { email },
      data: { confirmToken: hashToken(rawToken), confirmTokenExp: expiry },
    });

    const sent = await sendConfirmationEmail(email, buildConfirmUrl(rawToken, locale), locale);
    if (!sent) {
      return { success: false, errorKey: 'toastSendError' };
    }
    return { success: true, messageKey: GENERIC_SUBSCRIBE_MESSAGE_KEY };
  }

  if (existing.status === 'UNSUBSCRIBED') {
    logger.info('Re-subscribing previously unsubscribed user', { email });
    const { token: rawToken, expiry } = generateConfirmToken();

    await prisma.subscriber.update({
      where: { email },
      data: {
        status: 'PENDING',
        confirmToken: hashToken(rawToken),
        confirmTokenExp: expiry,
        unsubscribedAt: null,
        ipAddress,
        userAgent,
      },
    });

    const sent = await sendConfirmationEmail(email, buildConfirmUrl(rawToken, locale), locale);
    if (!sent) {
      // Revert state transition so an upstream email outage never leaves a
      // previously UNSUBSCRIBED user dangling in PENDING.
      await prisma.subscriber.update({
        where: { email },
        data: {
          status: 'UNSUBSCRIBED',
          unsubscribedAt: existing.unsubscribedAt,
          confirmToken: null,
          confirmTokenExp: null,
        },
      });
      return { success: false, errorKey: 'toastSendError' };
    }
    return { success: true, messageKey: GENERIC_SUBSCRIBE_MESSAGE_KEY };
  }

  return null;
}

async function cleanupPendingSubscriber(email: string): Promise<void> {
  try {
    await prisma.subscriber.deleteMany({
      where: { email, status: 'PENDING' },
    });
  } catch (cleanupError) {
    logger.warn('Failed to clean up pending subscriber after confirmation email failure', {
      email,
      error: cleanupError instanceof Error ? cleanupError.message : 'unknown error',
    });
  }
}

async function createPendingSubscriber(params: {
  email: string;
  confirmTokenDigest: string;
  confirmTokenExp: Date;
  ipAddress: string | null;
  userAgent: string | null;
}): Promise<'created' | 'conflict'> {
  try {
    await trackDatabaseQuery('subscriber.create', () =>
      prisma.subscriber.create({
        data: {
          email: params.email,
          status: 'PENDING',
          confirmToken: params.confirmTokenDigest,
          confirmTokenExp: params.confirmTokenExp,
          unsubToken: nanoid(32),
          ipAddress: params.ipAddress,
          userAgent: params.userAgent,
        },
      })
    );
    return 'created';
  } catch (createError) {
    if ((createError as { code?: string })?.code === 'P2002') {
      return 'conflict';
    }
    throw createError;
  }
}

/**
 * Suscribir a newsletter (Step 1: Enviar email de confirmación)
 */
export async function subscribeToNewsletter(formData: FormData): Promise<NewsletterActionResponse> {
  const rawData = { email: formData.get('email') as string };
  const locale: 'es' | 'en' = formData.get('locale') === 'en' ? 'en' : 'es';

  try {
    // 1. Validate email
    const validationResult = newsletterSchema.safeParse(rawData);
    if (!validationResult.success) {
      logger.warn('Newsletter validation failed', {
        error: validationResult.error.issues[0].message,
      });
      return { success: false, errorKey: validationResult.error.issues[0].message };
    }

    const { email } = validationResult.data;

    // 2. Rate limiting (fail-closed in production)
    const headersList = await headers();
    const request = new Request('http://localhost', { headers: headersList });
    const identifier = getClientIdentifier(request);

    const rateLimitResult = await safeRateLimit(newsletterRateLimiter, identifier, {
      mode: 'fail-closed',
      context: 'actions/newsletter',
    });

    if (!rateLimitResult.success) {
      logger.warn('Newsletter rate limit exceeded or unavailable', {
        identifier,
        email,
        unavailable: Boolean(rateLimitResult.unavailable),
      });
      return {
        success: false,
        errorKey: rateLimitResult.unavailable ? 'toastUnexpected' : 'toastRateLimit',
      };
    }

    // 3. Get IP and User-Agent for audit.
    const ipAddress = identifier === 'unknown' ? null : identifier;
    const userAgent = headersList.get('user-agent') ?? null;

    // 4. Check if subscriber exists
    const existing = await trackDatabaseQuery('subscriber.findUnique', () =>
      prisma.subscriber.findUnique({ where: { email } })
    );

    if (existing) {
      const result = await handleExistingSubscriber(existing, email, ipAddress, userAgent, locale);
      if (result) return result;
    }

    // 5. Create new subscriber (store SHA-256 digest of confirmToken at rest)
    logger.info('Creating new newsletter subscriber', { email });
    const { token: rawConfirmToken, expiry: confirmTokenExp } = generateConfirmToken();
    const created = await createPendingSubscriber({
      email,
      confirmTokenDigest: hashToken(rawConfirmToken),
      confirmTokenExp,
      ipAddress,
      userAgent,
    });

    if (created === 'conflict') {
      logger.info('Concurrent newsletter subscription race resolved idempotently', { email });
      return { success: true, messageKey: GENERIC_SUBSCRIBE_MESSAGE_KEY };
    }

    // 6. Send confirmation email with raw token
    const emailSent = await sendConfirmationEmail(
      email,
      buildConfirmUrl(rawConfirmToken, locale),
      locale
    );
    if (emailSent) {
      return { success: true, messageKey: GENERIC_SUBSCRIBE_MESSAGE_KEY };
    }

    // Avoid leaving an unconfirmed PENDING row behind when the initial email fails.
    await cleanupPendingSubscriber(email);
    return { success: false, errorKey: 'toastSendError' };
  } catch (error) {
    logger.error('Unexpected error in newsletter subscription', error as Error, {
      email: rawData?.email,
    });
    return { success: false, errorKey: 'toastUnexpected' };
  }
}
