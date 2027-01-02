import { type NextRequest, NextResponse } from 'next/server';
import { escapeHtml } from '@/lib/utils/string';

export const HTML_HEADERS = { 'Content-Type': 'text/html; charset=utf-8' } as const;

const DEFAULT_BODY_STYLE =
  'font-family: system-ui; max-width: 600px; margin: 80px auto; padding: 0 20px; text-align: center;';

export const COMPACT_HTML_BODY_STYLE =
  'font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;';

export function renderHtmlPage(options: {
  title: string;
  body: string;
  lang?: string;
  bodyStyle?: string;
}): string {
  const lang = options.lang ?? 'es';
  const bodyStyle = options.bodyStyle ?? DEFAULT_BODY_STYLE;

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, nofollow">
  <title>${options.title}</title>
  <style>
    body { ${bodyStyle} }
    .button { display: inline-block; margin-top: 24px; padding: 12px 24px; background: #3B82F6; color: white; text-decoration: none; border-radius: 8px; border: none; font-size: 16px; cursor: pointer; }
  </style>
</head>
<body>
  ${options.body}
</body>
</html>`;
}

export function htmlResponse(
  body: string,
  options: {
    title: string;
    status?: number;
    headers?: Record<string, string>;
    lang?: string;
    bodyStyle?: string;
  }
): NextResponse {
  return new NextResponse(
    renderHtmlPage({
      title: options.title,
      body,
      lang: options.lang,
      bodyStyle: options.bodyStyle,
    }),
    {
      status: options.status ?? 200,
      headers: { ...HTML_HEADERS, ...options.headers },
    }
  );
}

export function htmlMessageResponse(options: {
  title: string;
  heading: string;
  headingColor?: string;
  headingTag?: 'h1' | 'h2';
  bodyHtml: string;
  link?: { href: string; label: string; asButton?: boolean };
  status?: number;
  headers?: Record<string, string>;
  lang?: string;
  bodyStyle?: string;
}): NextResponse {
  const tag = options.headingTag ?? 'h1';
  const styleAttr = options.headingColor ? ` style="color: ${options.headingColor};"` : '';
  const linkClass = options.link?.asButton ? ' class="button"' : '';
  const linkHtml = options.link
    ? `<a href="${options.link.href}"${linkClass}>${options.link.label}</a>`
    : '';

  return htmlResponse(
    `<${tag}${styleAttr}>${options.heading}</${tag}>
      ${options.bodyHtml}
      ${linkHtml}`,
    {
      title: options.title,
      status: options.status,
      headers: options.headers,
      lang: options.lang,
      bodyStyle: options.bodyStyle,
    }
  );
}

export function renderConfirmationForm(options: {
  title: string;
  heading: string;
  headingColor?: string;
  headingTag?: 'h1' | 'h2';
  bodyHtml: string;
  warningHtml?: string;
  action: string;
  token: string;
  buttonLabel: string;
  buttonStyle?: string;
  disclaimer?: string;
  lang?: string;
  bodyStyle?: string;
}): NextResponse {
  const tag = options.headingTag ?? 'h1';
  const headingStyle = options.headingColor ? ` style="color: ${options.headingColor};"` : '';
  const buttonStyleAttr = options.buttonStyle
    ? ` style="${options.buttonStyle}"`
    : ' class="button"';
  const disclaimerHtml = options.disclaimer
    ? `<p style="color: #666; font-size: 14px; margin-top: 20px;">${options.disclaimer}</p>`
    : '';
  const hiddenLocale = options.lang
    ? `<input type="hidden" name="locale" value="${escapeHtml(options.lang)}">`
    : '';

  return htmlResponse(
    `<${tag}${headingStyle}>${options.heading}</${tag}>
      ${options.bodyHtml}
      ${options.warningHtml ?? ''}
      <form method="POST" action="${options.action}">
        <input type="hidden" name="token" value="${escapeHtml(options.token)}">
        ${hiddenLocale}
        <button type="submit"${buttonStyleAttr}>${options.buttonLabel}</button>
      </form>
      ${disclaimerHtml}`,
    {
      title: options.title,
      status: 200,
      lang: options.lang,
      bodyStyle: options.bodyStyle,
    }
  );
}

export async function extractFormPayload(
  request: NextRequest
): Promise<{ token: string | null; locale: string | null }> {
  const formData = await request.formData().catch(() => null);
  const rawToken = formData?.get('token');
  const rawLocale = formData?.get('locale');
  return {
    token: rawToken && typeof rawToken === 'string' ? rawToken : null,
    locale: rawLocale && typeof rawLocale === 'string' ? rawLocale : null,
  };
}

export async function extractFormToken(request: NextRequest): Promise<string | null> {
  const { token } = await extractFormPayload(request);
  return token;
}

export function serviceUnavailableHtmlResponse(bodyStyle?: string, lang = 'es'): NextResponse {
  const isEn = lang === 'en';
  return htmlMessageResponse({
    title: isEn ? 'Service temporarily unavailable' : 'Servicio temporalmente no disponible',
    heading: isEn ? 'Service temporarily unavailable' : 'Servicio temporalmente no disponible',
    headingColor: '#dc2626',
    headingTag: 'h2',
    bodyHtml: isEn
      ? '<p>We could not verify your request right now. Please try again in a few seconds.</p>'
      : '<p>No pudimos verificar tu solicitud en este momento. Intenta de nuevo en unos segundos.</p>',
    status: 503,
    headers: { 'Retry-After': '30' },
    lang,
    bodyStyle,
  });
}

export function rateLimitHtmlResponse(
  title: string,
  heading: string,
  body: string,
  link?: { href: string; label: string },
  bodyStyle?: string,
  lang = 'es'
): NextResponse {
  return htmlMessageResponse({
    title,
    heading,
    headingColor: '#F59E0B',
    bodyHtml: `<p>${body}</p>`,
    link,
    status: 429,
    headers: { 'Retry-After': '3600' },
    lang,
    bodyStyle,
  });
}

export function serverErrorHtmlResponse(
  title: string,
  heading: string,
  body: string,
  retry: string,
  link: { href: string; label: string },
  bodyStyle?: string,
  lang = 'es'
): NextResponse {
  return htmlMessageResponse({
    title,
    heading,
    headingColor: '#EF4444',
    bodyHtml: `<p>${body}</p><p>${retry}</p>`,
    link,
    status: 500,
    lang,
    bodyStyle,
  });
}
