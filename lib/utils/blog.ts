import type { Category, Post } from '@/types/sanity';

/**
 * Posts por página
 */
export const POSTS_PER_PAGE = 6;

/**
 * Calcula el número total de páginas
 */
export function getTotalPages(total: number, perPage: number = POSTS_PER_PAGE): number {
  return Math.ceil(total / perPage);
}

/**
 * Calcula el rango para la query de paginación
 */
export function getPaginationRange(page: number, perPage: number = POSTS_PER_PAGE) {
  const start = (page - 1) * perPage;
  const end = start + perPage;
  return { start, end };
}

/**
 * Genera array de números de página
 */
export function getPageNumbers(currentPage: number, totalPages: number): (number | 'ellipsis')[] {
  const delta = 2; // Cuántas páginas mostrar a cada lado
  const range: (number | 'ellipsis')[] = [];
  const rangeWithDots: (number | 'ellipsis')[] = [];

  for (
    let i = Math.max(2, currentPage - delta);
    i <= Math.min(totalPages - 1, currentPage + delta);
    i++
  ) {
    range.push(i);
  }

  if (currentPage - delta > 2) {
    rangeWithDots.push(1, 'ellipsis');
  } else {
    rangeWithDots.push(1);
  }

  rangeWithDots.push(...range);

  if (currentPage + delta < totalPages - 1) {
    rangeWithDots.push('ellipsis', totalPages);
  } else if (totalPages > 1) {
    rangeWithDots.push(totalPages);
  }

  return rangeWithDots;
}

/**
 * Extrae categoría única de un post
 */
export function getPrimaryCategory(post: Post): Category | undefined {
  return post.categories?.[0];
}

// Time unit configuration for relative time formatting
/**
 * Formatea fecha de publicación de manera relativa en el locale activo (`es` o `en`).
 */
export function getRelativeTime(date: string, locale = 'es'): string {
  const now = new Date();
  const publishedDate = new Date(date);
  const diffInSeconds = Math.floor((now.getTime() - publishedDate.getTime()) / 1000);
  const isEn = locale === 'en';
  const intlLocale = isEn ? 'en-US' : 'es-ES';

  if (diffInSeconds < 0) {
    return publishedDate.toLocaleDateString(intlLocale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  if (diffInSeconds < 60) {
    return isEn ? 'just now' : 'hace un momento';
  }

  const rtf = new Intl.RelativeTimeFormat(intlLocale, { numeric: 'always' });
  const units: Array<{ seconds: number; unit: Intl.RelativeTimeFormatUnit }> = [
    { seconds: 31536000, unit: 'year' },
    { seconds: 2592000, unit: 'month' },
    { seconds: 604800, unit: 'week' },
    { seconds: 86400, unit: 'day' },
    { seconds: 3600, unit: 'hour' },
    { seconds: 60, unit: 'minute' },
  ];

  for (const { seconds, unit } of units) {
    if (diffInSeconds >= seconds) {
      return rtf.format(-Math.floor(diffInSeconds / seconds), unit);
    }
  }

  return rtf.format(-Math.floor(diffInSeconds / 60), 'minute');
}
