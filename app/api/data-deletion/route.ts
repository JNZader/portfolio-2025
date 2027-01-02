import { nanoid } from 'nanoid';
import { type NextRequest, NextResponse } from 'next/server';
import {
  createGdprRateLimiters,
  getGdprMessages,
  resolveGdprLocale,
  storeToken,
  verifyGdprRequest,
} from '@/lib/api/gdpr-utils';
import { getSiteUrl } from '@/lib/config/site-url';
import { RESEND_TIMEOUT_MS } from '@/lib/email/constants';
import { resend } from '@/lib/email/resend';
import { logger } from '@/lib/monitoring/logger';
import { isRedisUnavailableError } from '@/lib/rate-limit/safe-limit';
import { escapeHtml } from '@/lib/utils/string';
import { dataDeletionSchema } from '@/lib/validations/gdpr';

const rateLimiters = createGdprRateLimiters('data-deletion', 2, '24 h');

export async function POST(request: NextRequest) {
  let reqLocale = resolveGdprLocale(request);
  try {
    const result = await verifyGdprRequest(
      request,
      dataDeletionSchema,
      rateLimiters,
      '/api/data-deletion',
      { es: 'mañana', en: 'tomorrow' }
    );

    if (!result.success) {
      return result.response;
    }

    const { email, locale } = result;
    reqLocale = locale;
    const msg = getGdprMessages(locale);
    const isEn = locale === 'en';
    const reason = (result.body as { reason?: string }).reason;

    // Generate and store verification token with reason and locale
    const token = nanoid(32);
    await storeToken('data-deletion', token, JSON.stringify({ email, reason, locale }));

    // Send verification email
    const confirmUrl = `${getSiteUrl()}/api/data-deletion/confirm?token=${token}&locale=${locale}`;

    try {
      const sendResult = await resend.emails.send(
        {
          from: process.env.RESEND_FROM_EMAIL ?? 'noreply@javierzader.com',
          to: email,
          subject: isEn
            ? '⚠️ Confirm deletion of your personal data'
            : '⚠️ Confirma la eliminación de tus datos',
          html: `
        <!DOCTYPE html>
        <html lang="${locale}">
        <head>
          <meta charset="UTF-8">
        </head>
        <body style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #dc2626;">${
            isEn ? '⚠️ Data Deletion Request' : '⚠️ Solicitud de Eliminación de Datos'
          }</h2>
          <p>${
            isEn
              ? 'You requested to <strong>permanently</strong> delete all of your personal data.'
              : 'Has solicitado eliminar <strong>permanentemente</strong> todos tus datos personales.'
          }</p>

          <div style="background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 16px; margin: 20px 0;">
            <p style="color: #991b1b; margin: 0; font-weight: bold;">${
              isEn ? 'This action is IRREVERSIBLE' : 'Esta acción es IRREVERSIBLE'
            }</p>
            <p style="color: #991b1b; margin: 8px 0 0 0; font-size: 14px;">
              ${
                isEn
                  ? 'This will remove: your subscription, preferences, and consent history.'
                  : 'Se eliminarán: tu suscripción, preferencias e historial de consentimientos.'
              }
            </p>
          </div>

          ${
            reason
              ? `<p><strong>${isEn ? 'Reason provided:' : 'Razón indicada:'}</strong> ${escapeHtml(reason)}</p>`
              : ''
          }

          <p>${isEn ? 'If you are sure, click the link below:' : 'Si estás seguro, haz clic en el siguiente enlace:'}</p>
          <p style="margin: 20px 0;">
            <a href="${confirmUrl}"
               style="background-color: #dc2626; color: white; padding: 12px 24px;
                      text-decoration: none; border-radius: 6px; display: inline-block;">
              ${isEn ? 'Confirm deletion' : 'Confirmar eliminación'}
            </a>
          </p>
          <p style="color: #666; font-size: 14px;">
            ${isEn ? 'This link expires in <strong>15 minutes</strong>.' : 'Este enlace expira en <strong>15 minutos</strong>.'}
          </p>
          <p style="color: #666; font-size: 14px;">
            ${
              isEn
                ? 'If you did not request this deletion, ignore this email and your data will remain safe.'
                : 'Si no solicitaste esta eliminación, ignora este email y tus datos permanecerán seguros.'
            }
          </p>
        </body>
        </html>
      `,
        },
        { signal: AbortSignal.timeout(RESEND_TIMEOUT_MS) }
      );

      // Anti-enumeration: never expose delivery failures once existence is resolved.
      if (sendResult.error) {
        logger.error('Failed to send deletion verification email', sendResult.error, {
          path: '/api/data-deletion',
          email,
        });
      }
    } catch (emailError) {
      logger.error('Failed to send deletion verification email', emailError, {
        path: '/api/data-deletion',
        email,
      });
    }

    // Generic message identical to the not-found path (see verifyGdprRequest)
    // so an attacker cannot distinguish whether the email exists.
    return NextResponse.json({ success: true, message: msg.emailNotFound });
  } catch (error) {
    const msg = getGdprMessages(reqLocale);
    logger.error('Data deletion request failed', error as Error, {
      path: '/api/data-deletion',
      method: 'POST',
    });
    if (isRedisUnavailableError(error)) {
      return NextResponse.json(
        {
          message: msg.serviceUnavailable,
        },
        { status: 503, headers: { 'Retry-After': '30' } }
      );
    }
    return NextResponse.json({ message: msg.serverError }, { status: 500 });
  }
}
