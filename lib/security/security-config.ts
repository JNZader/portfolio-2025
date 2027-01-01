/**
 * Configuracion centralizada de seguridad
 */

import { RATE_LIMIT_BUCKETS } from '@/lib/rate-limit/policy';

/**
 * Rate limits por endpoint
 */
export const RATE_LIMITS = {
  contact: {
    max: 3,
    window: '10m',
  },
  newsletter: {
    max: 5,
    window: '1h',
  },
  dataDeletion: {
    max: 2,
    window: '1d',
  },
  pageRead: {
    max: RATE_LIMIT_BUCKETS['page-read'],
    window: '1m',
  },
  pageMutation: {
    max: RATE_LIMIT_BUCKETS['page-mutation'],
    window: '1m',
  },
  apiRead: {
    max: RATE_LIMIT_BUCKETS['api-read'],
    window: '1m',
  },
  apiMutation: {
    max: RATE_LIMIT_BUCKETS['api-mutation'],
    window: '1m',
  },
} as const;

function isAllowedUrlOrigin(rawUrl: string, allowedList: readonly string[]): boolean {
  try {
    const candidate = new URL(rawUrl);
    return allowedList.some((allowed) => {
      try {
        const target = new URL(allowed);
        return candidate.protocol === target.protocol && candidate.host === target.host;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

export function getAllowedOrigins(): string[] {
  return [
    ...(process.env.NODE_ENV === 'production'
      ? []
      : ['http://localhost:3000', 'http://localhost:3001']),
    'https://javierzader.com',
    'https://www.javierzader.com',
    process.env.NEXT_PUBLIC_SITE_URL,
  ].filter((value): value is string => Boolean(value));
}

export function verifyCsrf(request: Request): boolean {
  const origin = request.headers.get('origin');
  const referer = request.headers.get('referer');
  const allowedOrigins = getAllowedOrigins();

  if (process.env.NODE_ENV === 'development') {
    if (origin) {
      try {
        const parsed = new URL(origin);
        if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
          return true;
        }
      } catch {
        return false;
      }
      return isAllowedUrlOrigin(origin, allowedOrigins);
    }
    return true;
  }

  if (origin) {
    return isAllowedUrlOrigin(origin, allowedOrigins);
  }

  if (referer) {
    return isAllowedUrlOrigin(referer, allowedOrigins);
  }

  return false;
}

/**
 * Response estándar para CSRF inválido
 */
export const CSRF_ERROR_RESPONSE = {
  message: 'Request origin not allowed',
  status: 403,
} as const;
