import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  COMPACT_HTML_BODY_STYLE,
  extractFormToken,
  htmlMessageResponse,
  rateLimitHtmlResponse,
  renderConfirmationForm,
  serviceUnavailableHtmlResponse,
} from '@/lib/api/confirmation-page';
import { claimToken, MESSAGES, restoreToken } from '@/lib/api/gdpr-utils';
import { getSiteUrl } from '@/lib/config/site-url';
import { RESEND_TIMEOUT_MS } from '@/lib/email/constants';
import { resend } from '@/lib/email/resend';
import { logger } from '@/lib/monitoring/logger';
import { confirmRateLimiter, getClientIdentifier } from '@/lib/rate-limit/redis';
import { isRedisUnavailableError, safeRateLimit } from '@/lib/rate-limit/safe-limit';
import { deleteUserData } from '@/lib/services/gdpr';
import { escapeHtml } from '@/lib/utils/string';

const deletionTokenPayloadSchema = z.object({
  email: z.string().email(),
  reason: z.string().optional(),
});

type DeletionTokenData = z.infer<typeof deletionTokenPayloadSchema>;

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

/**
 * GET renders a confirmation page ONLY without deleting data or consuming token.
 */
export async function GET(request: NextRequest) {
  const clientId = getClientIdentifier(request);
  const { success, unavailable } = await safeRateLimit(confirmRateLimiter, clientId, {
    mode: 'fail-closed',
    context: 'api/data-deletion/confirm',
  });

  if (unavailable) {
    return serviceUnavailableHtmlResponse(COMPACT_HTML_BODY_STYLE);
  }

  if (!success) {
    logger.warn('Data deletion confirm rate limit exceeded', { ip: clientId });
    return rateLimitHtmlResponse(
      'Confirmar eliminación de datos',
      'Demasiadas solicitudes',
      'Has realizado demasiados intentos. Intenta de nuevo en 1 hora.',
      undefined,
      COMPACT_HTML_BODY_STYLE
    );
  }

  const { searchParams } = new URL(request.url);
  const token = searchParams.get('token');

  if (!token) {
    return htmlMessageResponse({
      title: 'Confirmar eliminación de datos',
      heading: 'Enlace inválido',
      headingColor: '#dc2626',
      headingTag: 'h2',
      bodyHtml: `<p>${MESSAGES.tokenMissing}</p><p style="color: #666; font-size: 14px;">Solicita una nueva eliminación de datos desde la página de privacidad.</p>`,
      status: 400,
      bodyStyle: COMPACT_HTML_BODY_STYLE,
    });
  }

  return renderConfirmationForm({
    title: 'Confirmar eliminación de datos',
    heading: '⚠️ Confirmar eliminación de datos',
    headingColor: '#dc2626',
    headingTag: 'h2',
    bodyHtml:
      '<p>Estás a punto de eliminar <strong>permanentemente</strong> todos tus datos personales.</p>',
    warningHtml: `<div style="background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 16px; margin: 20px 0;">
        <p style="color: #991b1b; margin: 0; font-weight: bold;">Esta acción es IRREVERSIBLE</p>
        <p style="color: #991b1b; margin: 8px 0 0 0; font-size: 14px;">
          Se eliminarán: tu suscripción, preferencias e historial de consentimientos.
        </p>
      </div>`,
    action: '/api/data-deletion/confirm',
    token,
    buttonLabel: 'Confirmar eliminación',
    buttonStyle:
      'background-color: #dc2626; color: white; padding: 12px 24px; border: none; text-decoration: none; border-radius: 6px; display: inline-block; font-size: 16px; cursor: pointer;',
    disclaimer:
      'Si no solicitaste esta eliminación, cierra esta página y tus datos permanecerán seguros.',
    bodyStyle: COMPACT_HTML_BODY_STYLE,
  });
}

/**
 * POST performs atomic deletion and distinguishes transient DB errors (500 + token restore) from not_found (404).
 */
export async function POST(request: NextRequest) {
  try {
    const clientId = getClientIdentifier(request);
    const { success, unavailable } = await safeRateLimit(confirmRateLimiter, clientId, {
      mode: 'fail-closed',
      context: 'api/data-deletion/confirm:POST',
    });

    if (unavailable) {
      return NextResponse.json(
        { message: MESSAGES.serviceUnavailable },
        { status: 503, headers: { 'Retry-After': '30' } }
      );
    }

    if (!success) {
      logger.warn('Data deletion confirm rate limit exceeded', { ip: clientId });
      return NextResponse.json(
        { message: 'Demasiadas solicitudes. Intenta de nuevo en 1 hora.' },
        { status: 429, headers: { 'Retry-After': '3600' } }
      );
    }

    const token = await extractFormToken(request);
    if (!token) {
      return NextResponse.json({ message: MESSAGES.tokenMissing }, { status: 400 });
    }

    const rawData = await claimToken<string | DeletionTokenData>(token, 'data-deletion');
    if (!rawData) {
      return NextResponse.json({ message: MESSAGES.tokenExpired }, { status: 400 });
    }

    const parsedPayload = parseDeletionTokenPayload(rawData);
    if (!parsedPayload) {
      logger.warn('Malformed data deletion token payload', { path: '/api/data-deletion/confirm' });
      return NextResponse.json({ message: MESSAGES.tokenExpired }, { status: 400 });
    }

    const { email, reason } = parsedPayload.payload;
    const serializedData = parsedPayload.serialized;

    let result: Awaited<ReturnType<typeof deleteUserData>>;
    try {
      result = await deleteUserData(email);
    } catch (error) {
      await restoreToken('data-deletion', token, serializedData);
      throw error;
    }

    if (!result.success) {
      if (result.status === 'error') {
        await restoreToken('data-deletion', token, serializedData);
        return NextResponse.json({ message: result.message }, { status: 500 });
      }
      return NextResponse.json({ message: result.message }, { status: 404 });
    }

    try {
      const sendResult = await resend.emails.send(
        {
          from: process.env.RESEND_FROM_EMAIL ?? 'noreply@javierzader.com',
          to: email,
          subject: 'Datos eliminados correctamente',
          html: `<!DOCTYPE html>
          <html lang="es">
          <head><meta charset="UTF-8"></head>
          <body style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <h2>Datos Eliminados Correctamente</h2>
            <p>Hemos procesado tu solicitud de eliminación de datos.</p>
            <p>Toda la información asociada a tu email ha sido eliminada permanentemente de nuestros sistemas.</p>
            ${reason ? `<p><strong>Razón indicada:</strong> ${escapeHtml(reason)}</p>` : ''}
            <p style="color: #666; font-size: 14px;">
              Si esto fue un error, puedes volver a suscribirte en cualquier momento.
            </p>
          </body>
          </html>`,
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

    return NextResponse.redirect(`${getSiteUrl()}/data-request?deleted=true`, { status: 303 });
  } catch (error) {
    logger.error('Data deletion confirm failed', error as Error, {
      path: '/api/data-deletion/confirm',
      method: 'POST',
    });
    if (isRedisUnavailableError(error)) {
      return NextResponse.json(
        {
          message:
            MESSAGES.serviceUnavailable ??
            'Servicio temporalmente no disponible. Intenta de nuevo en unos segundos.',
        },
        { status: 503, headers: { 'Retry-After': '30' } }
      );
    }
    return NextResponse.json(
      { message: 'Error al eliminar datos. Intenta de nuevo más tarde.' },
      { status: 500 }
    );
  }
}
