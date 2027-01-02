import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  COMPACT_HTML_BODY_STYLE,
  extractFormPayload,
  htmlMessageResponse,
  rateLimitHtmlResponse,
  renderConfirmationForm,
  serviceUnavailableHtmlResponse,
} from '@/lib/api/confirmation-page';
import { claimToken, getGdprMessages, resolveGdprLocale, restoreToken } from '@/lib/api/gdpr-utils';
import { getSiteUrl } from '@/lib/config/site-url';
import { RESEND_TIMEOUT_MS } from '@/lib/email/constants';
import { resend } from '@/lib/email/resend';
import type { SupportedApiLocale } from '@/lib/i18n/api-translator';
import { logger } from '@/lib/monitoring/logger';
import { confirmRateLimiter, getClientIdentifier } from '@/lib/rate-limit/redis';
import { isRedisUnavailableError, safeRateLimit } from '@/lib/rate-limit/safe-limit';
import { localizedPath } from '@/lib/seo/locale-url';
import { deleteUserData } from '@/lib/services/gdpr';
import { escapeHtml } from '@/lib/utils/string';

const deletionTokenPayloadSchema = z.object({
  email: z.email(),
  reason: z.string().optional(),
  locale: z.enum(['es', 'en']).optional(),
});

type DeletionTokenData = z.infer<typeof deletionTokenPayloadSchema>;
type GdprMessages = ReturnType<typeof getGdprMessages>;

function parseDeletionTokenPayload(
  raw: unknown
): { payload: DeletionTokenData; serialized: string } | null {
  try {
    const parsed: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const validated = deletionTokenPayloadSchema.safeParse(parsed);
    if (!validated.success) return null;
    const serialized = typeof raw === 'string' ? raw : JSON.stringify(validated.data);
    return { payload: validated.data, serialized };
  } catch {
    return null;
  }
}

function buildDeletionMissingTokenResponse(locale: SupportedApiLocale, msg: GdprMessages) {
  const isEn = locale === 'en';
  const hint = isEn
    ? 'Please submit a new deletion request from the data request page.'
    : 'Solicita una nueva eliminación de datos desde la página de privacidad.';

  return htmlMessageResponse({
    title: isEn ? 'Confirm data deletion' : 'Confirmar eliminación de datos',
    heading: isEn ? 'Invalid link' : 'Enlace inválido',
    headingColor: '#dc2626',
    headingTag: 'h2',
    bodyHtml: `<p>${msg.tokenMissing}</p><p style="color: #666; font-size: 14px;">${hint}</p>`,
    status: 400,
    lang: locale,
    bodyStyle: COMPACT_HTML_BODY_STYLE,
  });
}

function buildDeletionConfirmFormResponse(locale: SupportedApiLocale, token: string) {
  const isEn = locale === 'en';
  const irreversibleTitle = isEn ? 'This action is IRREVERSIBLE' : 'Esta acción es IRREVERSIBLE';
  const irreversibleDetail = isEn
    ? 'This will remove: your subscription, preferences, and consent history.'
    : 'Se eliminarán: tu suscripción, preferencias e historial de consentimientos.';

  return renderConfirmationForm({
    title: isEn ? 'Confirm data deletion' : 'Confirmar eliminación de datos',
    heading: isEn ? '⚠️ Confirm data deletion' : '⚠️ Confirmar eliminación de datos',
    headingColor: '#dc2626',
    headingTag: 'h2',
    bodyHtml: isEn
      ? '<p>You are about to <strong>permanently</strong> delete all of your personal data.</p>'
      : '<p>Estás a punto de eliminar <strong>permanentemente</strong> todos tus datos personales.</p>',
    warningHtml: `<div style="background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 16px; margin: 20px 0;">
        <p style="color: #991b1b; margin: 0; font-weight: bold;">${irreversibleTitle}</p>
        <p style="color: #991b1b; margin: 8px 0 0 0; font-size: 14px;">${irreversibleDetail}</p>
      </div>`,
    action: '/api/data-deletion/confirm',
    token,
    buttonLabel: isEn ? 'Confirm deletion' : 'Confirmar eliminación',
    buttonStyle:
      'background-color: #dc2626; color: white; padding: 12px 24px; border: none; text-decoration: none; border-radius: 6px; display: inline-block; font-size: 16px; cursor: pointer;',
    disclaimer: isEn
      ? 'If you did not request this deletion, close this page and your data will remain safe.'
      : 'Si no solicitaste esta eliminación, cierra esta página y tus datos permanecerán seguros.',
    lang: locale,
    bodyStyle: COMPACT_HTML_BODY_STYLE,
  });
}

function buildDeletionConfirmationEmailHtml(locale: SupportedApiLocale, reason?: string): string {
  const isEn = locale === 'en';
  const heading = isEn ? 'Data Deleted Successfully' : 'Datos Eliminados Correctamente';
  const processed = isEn
    ? 'We have processed your data deletion request.'
    : 'Hemos procesado tu solicitud de eliminación de datos.';
  const removed = isEn
    ? 'All information associated with your email address has been permanently deleted from our systems.'
    : 'Toda la información asociada a tu email ha sido eliminada permanentemente de nuestros sistemas.';
  const reasonLabel = isEn ? 'Reason provided:' : 'Razón indicada:';
  const reasonHtml = reason ? `<p><strong>${reasonLabel}</strong> ${escapeHtml(reason)}</p>` : '';
  const mistakeNote = isEn
    ? 'If this was a mistake, you can subscribe again at any time.'
    : 'Si esto fue un error, puedes volver a suscribirte en cualquier momento.';

  return `<!DOCTYPE html>
    <html lang="${locale}">
    <head><meta charset="UTF-8"></head>
    <body style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
      <h2>${heading}</h2>
      <p>${processed}</p>
      <p>${removed}</p>
      ${reasonHtml}
      <p style="color: #666; font-size: 14px;">${mistakeNote}</p>
    </body>
    </html>`;
}

async function checkPostConfirmRateLimit(
  request: NextRequest,
  msg: GdprMessages
): Promise<NextResponse | null> {
  const clientId = getClientIdentifier(request);
  const { success, unavailable } = await safeRateLimit(confirmRateLimiter, clientId, {
    mode: 'fail-closed',
    context: 'api/data-deletion/confirm:POST',
  });

  if (unavailable) {
    return NextResponse.json(
      { message: msg.serviceUnavailable },
      { status: 503, headers: { 'Retry-After': '30' } }
    );
  }

  if (!success) {
    logger.warn('Data deletion confirm rate limit exceeded', { ip: clientId });
    return NextResponse.json(
      { message: msg.rateLimitHour },
      { status: 429, headers: { 'Retry-After': '3600' } }
    );
  }

  return null;
}

async function sendDeletionConfirmationEmail(
  email: string,
  locale: SupportedApiLocale,
  reason?: string
) {
  const subject = locale === 'en' ? 'Your data has been deleted' : 'Datos eliminados correctamente';

  try {
    const sendResult = await resend.emails.send(
      {
        from: process.env.RESEND_FROM_EMAIL ?? 'noreply@javierzader.com',
        to: email,
        subject,
        html: buildDeletionConfirmationEmailHtml(locale, reason),
      },
      { signal: AbortSignal.timeout(RESEND_TIMEOUT_MS) }
    );
    if (sendResult.error) {
      logger.error('Failed to send deletion confirmation email', sendResult.error, {
        path: '/api/data-deletion/confirm',
        email,
      });
    }
  } catch (emailError) {
    logger.error('Failed to send deletion confirmation email', emailError, {
      path: '/api/data-deletion/confirm',
      email,
    });
  }
}

/**
 * GET renders a confirmation page ONLY without deleting data or consuming token.
 */
export async function GET(request: NextRequest) {
  const locale = resolveGdprLocale(request);
  const msg = getGdprMessages(locale);
  const isEn = locale === 'en';
  const clientId = getClientIdentifier(request);
  const { success, unavailable } = await safeRateLimit(confirmRateLimiter, clientId, {
    mode: 'fail-closed',
    context: 'api/data-deletion/confirm',
  });

  if (unavailable) {
    return serviceUnavailableHtmlResponse(COMPACT_HTML_BODY_STYLE, locale);
  }

  if (!success) {
    logger.warn('Data deletion confirm rate limit exceeded', { ip: clientId });
    return rateLimitHtmlResponse(
      isEn ? 'Confirm data deletion' : 'Confirmar eliminación de datos',
      isEn ? 'Too many requests' : 'Demasiadas solicitudes',
      msg.rateLimitHour,
      undefined,
      COMPACT_HTML_BODY_STYLE,
      locale
    );
  }

  const { searchParams } = new URL(request.url);
  const token = searchParams.get('token');
  if (!token) {
    return buildDeletionMissingTokenResponse(locale, msg);
  }

  return buildDeletionConfirmFormResponse(locale, token);
}

/**
 * POST performs atomic deletion and distinguishes transient DB errors (500 + token restore) from not_found (404).
 */
export async function POST(request: NextRequest) {
  const { token, locale: formLocale } = await extractFormPayload(request);
  let locale = resolveGdprLocale(request, formLocale);
  let msg = getGdprMessages(locale);

  try {
    const rateLimitError = await checkPostConfirmRateLimit(request, msg);
    if (rateLimitError) return rateLimitError;

    if (!token) {
      return NextResponse.json({ message: msg.tokenMissing }, { status: 400 });
    }

    const rawData = await claimToken<string | DeletionTokenData>(token, 'data-deletion');
    if (!rawData) {
      return NextResponse.json({ message: msg.tokenExpired }, { status: 400 });
    }

    const parsedPayload = parseDeletionTokenPayload(rawData);
    if (!parsedPayload) {
      logger.warn('Malformed data deletion token payload', { path: '/api/data-deletion/confirm' });
      return NextResponse.json({ message: msg.tokenExpired }, { status: 400 });
    }

    const { email, reason, locale: payloadLocale } = parsedPayload.payload;
    if (payloadLocale) {
      locale = payloadLocale;
      msg = getGdprMessages(locale);
    }

    const deletionOutcome = await executeAtomicDeletion(
      email,
      token,
      parsedPayload.serialized,
      msg
    );
    if (deletionOutcome) return deletionOutcome;

    await sendDeletionConfirmationEmail(email, locale, reason);

    return NextResponse.redirect(
      `${getSiteUrl()}${localizedPath('/data-request', locale)}?deleted=true`,
      { status: 303 }
    );
  } catch (error) {
    logger.error('Data deletion confirm failed', error as Error, {
      path: '/api/data-deletion/confirm',
      method: 'POST',
    });
    if (isRedisUnavailableError(error)) {
      return NextResponse.json(
        { message: msg.serviceUnavailable },
        { status: 503, headers: { 'Retry-After': '30' } }
      );
    }
    return NextResponse.json({ message: msg.deletionError }, { status: 500 });
  }
}

async function executeAtomicDeletion(
  email: string,
  token: string,
  serializedData: string,
  msg: GdprMessages
): Promise<NextResponse | null> {
  let result: Awaited<ReturnType<typeof deleteUserData>>;
  try {
    result = await deleteUserData(email);
  } catch (error) {
    await restoreToken('data-deletion', token, serializedData);
    throw error;
  }

  if (result.success) return null;

  if (result.status === 'error') {
    await restoreToken('data-deletion', token, serializedData);
    return NextResponse.json({ message: msg.deletionError }, { status: 500 });
  }

  return NextResponse.json({ message: msg.notFoundData }, { status: 404 });
}
