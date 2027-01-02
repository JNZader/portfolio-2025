import { type NextRequest, NextResponse } from 'next/server';
import {
  COMPACT_HTML_BODY_STYLE,
  extractFormPayload,
  htmlMessageResponse,
  rateLimitHtmlResponse,
  renderConfirmationForm,
  serviceUnavailableHtmlResponse,
} from '@/lib/api/confirmation-page';
import { claimToken, getGdprMessages, resolveGdprLocale, restoreToken } from '@/lib/api/gdpr-utils';
import type { SupportedApiLocale } from '@/lib/i18n/api-translator';
import { logger } from '@/lib/monitoring/logger';
import { confirmRateLimiter, getClientIdentifier } from '@/lib/rate-limit/redis';
import { isRedisUnavailableError, safeRateLimit } from '@/lib/rate-limit/safe-limit';
import { exportUserData } from '@/lib/services/gdpr';

type GdprMessages = ReturnType<typeof getGdprMessages>;

function parseOptionalLocale(value: unknown): SupportedApiLocale | undefined {
  if (value === 'en' || value === 'es') return value;
  return undefined;
}

function parseJsonExportToken(
  raw: string
): { email: string; locale?: SupportedApiLocale; serialized: string } | null {
  try {
    const parsed = JSON.parse(raw) as { email?: unknown; locale?: unknown };
    if (typeof parsed.email !== 'string') return null;
    return {
      email: parsed.email,
      locale: parseOptionalLocale(parsed.locale),
      serialized: raw,
    };
  } catch {
    return null;
  }
}

function parseExportToken(
  raw: unknown
): { email: string; locale?: SupportedApiLocale; serialized: string } | null {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      return parseJsonExportToken(raw);
    }
    return { email: raw, serialized: raw };
  }

  if (raw && typeof raw === 'object' && 'email' in raw) {
    const obj = raw as { email?: unknown; locale?: unknown };
    if (typeof obj.email === 'string') {
      return {
        email: obj.email,
        locale: parseOptionalLocale(obj.locale),
        serialized: JSON.stringify(raw),
      };
    }
  }
  return null;
}

function buildExportMissingTokenResponse(locale: SupportedApiLocale, msg: GdprMessages) {
  const isEn = locale === 'en';
  const hint = isEn
    ? 'Please submit a new data export request from the data request page.'
    : 'Solicita una nueva exportación de datos desde la página de privacidad.';

  return htmlMessageResponse({
    title: isEn ? 'Confirm data export' : 'Confirmar exportación de datos',
    heading: isEn ? 'Invalid link' : 'Enlace inválido',
    headingColor: '#dc2626',
    headingTag: 'h2',
    bodyHtml: `<p>${msg.tokenMissing}</p><p style="color: #666; font-size: 14px;">${hint}</p>`,
    status: 400,
    lang: locale,
    bodyStyle: COMPACT_HTML_BODY_STYLE,
  });
}

function buildExportConfirmFormResponse(locale: SupportedApiLocale, token: string) {
  const isEn = locale === 'en';

  return renderConfirmationForm({
    title: isEn ? 'Confirm data export' : 'Confirmar exportación de datos',
    heading: isEn ? 'Confirm data export' : 'Confirmar exportación de datos',
    headingTag: 'h2',
    bodyHtml: isEn
      ? '<p>You are about to download all personal data associated with this link.</p>'
      : '<p>Estás a punto de descargar todos tus datos personales asociados a este enlace.</p>',
    action: '/api/data-export/confirm',
    token,
    buttonLabel: isEn ? 'Download my data' : 'Descargar mis datos',
    buttonStyle:
      'background-color: #2563eb; color: white; padding: 12px 24px; border: none; text-decoration: none; border-radius: 6px; display: inline-block; font-size: 16px; cursor: pointer;',
    disclaimer: isEn
      ? 'If you did not request this export, close this page and nothing will be downloaded.'
      : 'Si no solicitaste esta exportación, cierra esta página y no se descargará nada.',
    lang: locale,
    bodyStyle: COMPACT_HTML_BODY_STYLE,
  });
}

async function checkExportPostRateLimit(
  request: NextRequest,
  msg: GdprMessages
): Promise<NextResponse | null> {
  const clientId = getClientIdentifier(request);
  const { success, unavailable } = await safeRateLimit(confirmRateLimiter, clientId, {
    mode: 'fail-closed',
    context: 'api/data-export/confirm:POST',
  });

  if (unavailable) {
    return NextResponse.json(
      { message: msg.serviceUnavailable },
      { status: 503, headers: { 'Retry-After': '30' } }
    );
  }

  if (!success) {
    logger.warn('Data export confirm rate limit exceeded', { ip: clientId });
    return NextResponse.json(
      { message: msg.rateLimitHour },
      { status: 429, headers: { 'Retry-After': '3600' } }
    );
  }

  return null;
}

/**
 * GET renders a confirmation page ONLY without consuming the token or exporting data.
 */
export async function GET(request: NextRequest) {
  const locale = resolveGdprLocale(request);
  const msg = getGdprMessages(locale);
  const isEn = locale === 'en';
  const clientId = getClientIdentifier(request);
  const { success, unavailable } = await safeRateLimit(confirmRateLimiter, clientId, {
    mode: 'fail-closed',
    context: 'api/data-export/confirm',
  });

  if (unavailable) {
    return serviceUnavailableHtmlResponse(COMPACT_HTML_BODY_STYLE, locale);
  }

  if (!success) {
    logger.warn('Data export confirm rate limit exceeded', { ip: clientId });
    return rateLimitHtmlResponse(
      isEn ? 'Confirm data export' : 'Confirmar exportación de datos',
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
    return buildExportMissingTokenResponse(locale, msg);
  }

  return buildExportConfirmFormResponse(locale, token);
}

/**
 * POST consumes the single-use token and returns the JSON PII download (with no-store).
 */
export async function POST(request: NextRequest) {
  const { token, locale: formLocale } = await extractFormPayload(request);
  let locale = resolveGdprLocale(request, formLocale);
  let msg = getGdprMessages(locale);

  try {
    const rateLimitError = await checkExportPostRateLimit(request, msg);
    if (rateLimitError) return rateLimitError;

    if (!token) {
      return NextResponse.json({ message: msg.tokenMissing }, { status: 400 });
    }

    const claimed = await claimToken<unknown>(token, 'data-export');
    const parsed = claimed ? parseExportToken(claimed) : null;
    if (!parsed) {
      return NextResponse.json({ message: msg.tokenExpired }, { status: 400 });
    }

    if (parsed.locale) {
      locale = parsed.locale;
      msg = getGdprMessages(locale);
    }

    let userData: Awaited<ReturnType<typeof exportUserData>>;
    try {
      userData = await exportUserData(parsed.email);
    } catch (error) {
      await restoreToken('data-export', token, parsed.serialized);
      throw error;
    }

    if (!userData) {
      return NextResponse.json({ message: msg.notFoundData }, { status: 404 });
    }

    return new NextResponse(JSON.stringify(userData, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, max-age=0',
        'Content-Disposition': `attachment; filename="data-export-${parsed.email.replace(/[^a-z0-9._-]/gi, '_')}-${Date.now()}.json"`,
      },
    });
  } catch (error) {
    logger.error('Data export confirm failed', error as Error, {
      path: '/api/data-export/confirm',
      method: 'POST',
    });
    if (isRedisUnavailableError(error)) {
      return NextResponse.json(
        { message: msg.serviceUnavailable },
        { status: 503, headers: { 'Retry-After': '30' } }
      );
    }
    return NextResponse.json({ message: msg.exportError }, { status: 500 });
  }
}
