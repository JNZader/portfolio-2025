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
import { dataExportSchema } from '@/lib/validations/gdpr';

const rateLimiters = createGdprRateLimiters('data-export', 3, '1 h');

export async function POST(request: NextRequest) {
  let reqLocale = resolveGdprLocale(request);
  try {
    const result = await verifyGdprRequest(
      request,
      dataExportSchema,
      rateLimiters,
      '/api/data-export',
      { es: 'en 1 hora', en: 'in 1 hour' }
    );

    if (!result.success) {
      return result.response;
    }

    const { email, locale } = result;
    reqLocale = locale;
    const msg = getGdprMessages(locale);
    const isEn = locale === 'en';

    // Generate and store verification token with locale
    const token = nanoid(32);
    await storeToken('data-export', token, JSON.stringify({ email, locale }));

    // Send verification email
    const confirmUrl = `${getSiteUrl()}/api/data-export/confirm?token=${token}&locale=${locale}`;

    try {
      const sendResult = await resend.emails.send(
        {
          from: process.env.RESEND_FROM_EMAIL ?? 'noreply@javierzader.com',
          to: email,
          subject: isEn
            ? 'Confirm your data export request'
            : 'Confirma tu solicitud de exportación de datos',
          html: `
        <!DOCTYPE html>
        <html lang="${locale}">
        <head>
          <meta charset="UTF-8">
        </head>
        <body style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2>${isEn ? 'Data Export Request' : 'Solicitud de Exportación de Datos'}</h2>
          <p>${isEn ? 'You requested an export of your personal data.' : 'Has solicitado exportar tus datos personales.'}</p>
          <p>${isEn ? 'Click the link below to download your data:' : 'Haz clic en el siguiente enlace para descargar tus datos:'}</p>
          <p style="margin: 20px 0;">
            <a href="${confirmUrl}"
               style="background-color: #2563eb; color: white; padding: 12px 24px;
                      text-decoration: none; border-radius: 6px; display: inline-block;">
              ${isEn ? 'Download my data' : 'Descargar mis datos'}
            </a>
          </p>
          <p style="color: #666; font-size: 14px;">
            ${isEn ? 'This link expires in <strong>15 minutes</strong>.' : 'Este enlace expira en <strong>15 minutos</strong>.'}
          </p>
          <p style="color: #666; font-size: 14px;">
            ${
              isEn
                ? 'If you did not request this export, you can safely ignore this email.'
                : 'Si no solicitaste esta exportación, puedes ignorar este email.'
            }
          </p>
        </body>
        </html>
      `,
        },
        { signal: AbortSignal.timeout(RESEND_TIMEOUT_MS) }
      );

      // Anti-enumeration: never return a distinct error status after user existence is resolved.
      if (sendResult.error) {
        logger.error('Failed to send export verification email', sendResult.error, {
          path: '/api/data-export',
          email,
        });
      }
    } catch (emailError) {
      logger.error('Failed to send export verification email', emailError, {
        path: '/api/data-export',
        email,
      });
    }

    // Generic message identical to the not-found path (see verifyGdprRequest)
    // so an attacker cannot distinguish whether the email exists.
    return NextResponse.json({ success: true, message: msg.emailNotFound });
  } catch (error) {
    const msg = getGdprMessages(reqLocale);
    logger.error('Data export request failed', error as Error, {
      path: '/api/data-export',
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
