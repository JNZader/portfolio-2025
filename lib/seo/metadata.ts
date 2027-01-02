export const SITE_NAME_BY_LOCALE = {
  es: 'Javier Zader — Backend Developer · Sistemas end-to-end',
  en: 'Javier Zader — Backend Developer · End-to-end systems',
} as const;

export function ogSiteName(locale: string): string {
  return locale === 'en' ? SITE_NAME_BY_LOCALE.en : SITE_NAME_BY_LOCALE.es;
}

/**
 * OG locale fields (`og:locale` / `og:locale:alternate` / `siteName`) for a given
 * app locale. When a route sets its own `openGraph` object inside `generateMetadata`,
 * it REPLACES the parent layout's `openGraph` — losing `og:locale` and `siteName` —
 * so per-page `openGraph` blocks spread this in.
 */
export function ogLocaleFields(locale: string): {
  locale: string;
  alternateLocale: string;
  siteName: string;
} {
  return locale === 'en'
    ? { locale: 'en_US', alternateLocale: 'es_AR', siteName: SITE_NAME_BY_LOCALE.en }
    : { locale: 'es_AR', alternateLocale: 'en_US', siteName: SITE_NAME_BY_LOCALE.es };
}
