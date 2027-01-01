import { type NextRequest, NextResponse } from 'next/server';
import {
  COMPACT_HTML_BODY_STYLE,
  extractFormToken,
  htmlMessageResponse,
  rateLimitHtmlResponse,
  renderConfirmationForm,
  serviceUnavailableHtmlResponse,
} from '@/lib/api/confirmation-page';
import { claimToken, MESSAGES, restoreToken } from '@/lib/api/gdpr-utils';
import { logger } from '@/lib/monitoring/logger';
import { confirmRateLimiter, getClientIdentifier } from '@/lib/rate-limit/redis';
import { isRedisUnavailableError, safeRateLimit } from '@/lib/rate-limit/safe-limit';
import { exportUserData } from '@/lib/services/gdpr';

/**
 * GET renders a confirmation page ONLY without consuming the token or exporting data.
 */
export async function GET(request: NextRequest) {
  const clientId = getClientIdentifier(request);
  const { success, unavailable } = await safeRateLimit(confirmRateLimiter, clientId, {
    mode: 'fail-closed',
    context: 'api/data-export/confirm',
  });

  if (unavailable) {
    return serviceUnavailableHtmlResponse(COMPACT_HTML_BODY_STYLE);
  }

  if (!success) {
    logger.warn('Data export confirm rate limit exceeded', { ip: clientId });
    return rateLimitHtmlResponse(
      'Confirmar exportación de datos',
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
      title: 'Confirmar exportación de datos',
      heading: 'Enlace inválido',
      headingColor: '#dc2626',
      headingTag: 'h2',
      bodyHtml: `<p>${MESSAGES.tokenMissing}</p><p style="color: #666; font-size: 14px;">Solicita una nueva exportación de datos desde la página de privacidad.</p>`,
      status: 400,
      bodyStyle: COMPACT_HTML_BODY_STYLE,
    });
  }

  return renderConfirmationForm({
    title: 'Confirmar exportación de datos',
    heading: 'Confirmar exportación de datos',
    headingTag: 'h2',
    bodyHtml:
      '<p>Estás a punto de descargar todos tus datos personales asociados a este enlace.</p>',
    action: '/api/data-export/confirm',
    token,
    buttonLabel: 'Descargar mis datos',
    buttonStyle:
      'background-color: #2563eb; color: white; padding: 12px 24px; border: none; text-decoration: none; border-radius: 6px; display: inline-block; font-size: 16px; cursor: pointer;',
    disclaimer: 'Si no solicitaste esta exportación, cierra esta página y no se descargará nada.',
    bodyStyle: COMPACT_HTML_BODY_STYLE,
  });
}

/**
 * POST consumes the single-use token and returns the JSON PII download (with no-store).
 */
export async function POST(request: NextRequest) {
  try {
    const clientId = getClientIdentifier(request);
    const { success, unavailable } = await safeRateLimit(confirmRateLimiter, clientId, {
      mode: 'fail-closed',
      context: 'api/data-export/confirm:POST',
    });

    if (unavailable) {
      return NextResponse.json(
        { message: MESSAGES.serviceUnavailable },
        { status: 503, headers: { 'Retry-After': '30' } }
      );
    }

    if (!success) {
      logger.warn('Data export confirm rate limit exceeded', { ip: clientId });
      return NextResponse.json(
        { message: 'Demasiadas solicitudes. Intenta de nuevo en 1 hora.' },
        { status: 429, headers: { 'Retry-After': '3600' } }
      );
    }

    const token = await extractFormToken(request);
    if (!token) {
      return NextResponse.json({ message: MESSAGES.tokenMissing }, { status: 400 });
    }

    const email = await claimToken<string>(token, 'data-export');
    if (!email) {
      return NextResponse.json({ message: MESSAGES.tokenExpired }, { status: 400 });
    }

    let userData: Awaited<ReturnType<typeof exportUserData>>;
    try {
      userData = await exportUserData(email);
    } catch (error) {
      await restoreToken('data-export', token, email);
      throw error;
    }

    if (!userData) {
      return NextResponse.json(
        { message: 'No se encontraron datos para este email' },
        { status: 404 }
      );
    }

    return new NextResponse(JSON.stringify(userData, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, max-age=0',
        'Content-Disposition': `attachment; filename="data-export-${email.replace(/[^a-z0-9._-]/gi, '_')}-${Date.now()}.json"`,
      },
    });
  } catch (error) {
    logger.error('Data export confirm failed', error as Error, {
      path: '/api/data-export/confirm',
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
      { message: 'Error al exportar datos. Intenta de nuevo más tarde.' },
      { status: 500 }
    );
  }
}
