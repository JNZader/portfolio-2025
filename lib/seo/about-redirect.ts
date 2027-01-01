export type AboutRedirectParams = Readonly<Record<string, string | readonly string[] | undefined>>;

function toParamEntries(value: string | readonly string[] | undefined): readonly string[] {
  if (typeof value === 'string') return [value];
  return value ?? [];
}

export function buildAboutRedirect(locale: string, params: AboutRedirectParams): string {
  const path = locale === 'en' ? '/en' : '/';
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const entry of toParamEntries(value)) {
      query.append(key, entry);
    }
  }
  const serializedQuery = query.toString();
  const suffix = serializedQuery ? `?${serializedQuery}` : '';
  return `${path}${suffix}#sobre-mi`;
}
