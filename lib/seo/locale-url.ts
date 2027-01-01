import { SITE_URL } from '@/lib/config/site-config';

function normalizeRoutePath(path: string): string {
  if (path === '/') return '';
  return path.startsWith('/') ? path : `/${path}`;
}

export function localizedPath(path: string, locale: string): string {
  const normalizedPath = normalizeRoutePath(path);
  return locale === 'en' ? `/en${normalizedPath}` : normalizedPath || '/';
}

export function localizedUrl(path: string, locale: string): string {
  return `${SITE_URL}${localizedPath(path, locale)}`;
}
