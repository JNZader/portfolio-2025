import { createTranslator } from 'next-intl';
import en from '@/messages/en.json';
import es from '@/messages/es.json';

const messages = { es, en } as const;

/**
 * Translator for API route handlers: `t(key)` with string keys. Route
 * handlers compose keys dynamically (page builders receive key names), so the
 * strict per-key literal typing that next-intl applies to React components is
 * deliberately loosened at this single boundary. Keys still must exist in
 * BOTH messages files — key parity is enforced by the route tests, which fail
 * on next-intl's MISSING_MESSAGE output.
 */
export type ApiTranslator = (key: string) => string;
export type SupportedApiLocale = 'es' | 'en';

type ApiNamespace = 'NewsletterConfirmPage' | 'NewsletterUnsubscribePage';

function parseAcceptedLocales(headerValue: string): SupportedApiLocale {
  const candidates = headerValue
    .split(',')
    .map((entry, index) => {
      const [rawTag, ...params] = entry.trim().toLowerCase().split(';');
      let q = 1.0;
      for (const p of params) {
        const match = /^q=([0-9.]+)$/.exec(p.trim());
        if (match) {
          const parsed = Number.parseFloat(match[1]);
          if (Number.isFinite(parsed)) q = parsed;
        }
      }
      return { tag: rawTag, q, index };
    })
    .filter((item) => item.tag.length > 0 && item.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);

  for (const { tag } of candidates) {
    if (tag.startsWith('en')) return 'en';
    if (tag.startsWith('es')) return 'es';
  }
  return 'es';
}

export function resolveApiLocale(
  request: Request,
  explicitLocale?: string | null
): SupportedApiLocale {
  if (explicitLocale === 'en' || explicitLocale === 'es') {
    return explicitLocale;
  }
  try {
    const paramLocale = new URL(request.url).searchParams.get('locale');
    if (paramLocale === 'en' || paramLocale === 'es') {
      return paramLocale;
    }
  } catch {
    // Ignore invalid request URLs in mocked tests
  }
  return parseAcceptedLocales(request.headers.get('accept-language') ?? '');
}

/**
 * Resolve both resolved locale and next-intl translator for API route handlers.
 */
export function getApiTranslationContext(
  request: Request,
  namespace: ApiNamespace,
  explicitLocale?: string | null
): { locale: SupportedApiLocale; t: ApiTranslator } {
  const locale = resolveApiLocale(request, explicitLocale);
  const t = createTranslator({ locale, messages: messages[locale], namespace });
  return { locale, t: t as unknown as ApiTranslator };
}

/**
 * Backwards-compatible wrapper returning only the translator function.
 */
export function getApiTranslator(request: Request, namespace: ApiNamespace): ApiTranslator {
  return getApiTranslationContext(request, namespace).t;
}
