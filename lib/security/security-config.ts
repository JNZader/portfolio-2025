/**
 * Configuracion centralizada de seguridad
 *
 * Este archivo contiene todas las configuraciones de seguridad
 * del proyecto en un solo lugar para facil mantenimiento.
 */

import { RATE_LIMIT_BUCKETS } from '@/lib/rate-limit/policy';

/**
 * Dominios permitidos para CORS
 */
export const ALLOWED_ORIGINS = [
  ...(process.env.NODE_ENV === 'production'
    ? []
    : ['http://localhost:3000', 'http://localhost:3001']),
  'https://javierzader.com',
  'https://www.javierzader.com',
  process.env.NEXT_PUBLIC_SITE_URL,
].filter(Boolean) as string[];

/**
 * Dominios permitidos para CSP
 */
export const CSP_ALLOWED_DOMAINS = {
  scripts: [
    'https://vercel.live',
    'https://va.vercel-scripts.com',
    'https://*.giscus.app',
    'https://www.googletagmanager.com',
    'https://www.google-analytics.com',
    'https://*.sanity.io',
    'https://core.sanity-cdn.com',
  ],
  styles: ['https://fonts.googleapis.com', 'https://maxcdn.bootstrapcdn.com'],
  fonts: ['https://fonts.gstatic.com', 'https://maxcdn.bootstrapcdn.com'],
  images: [
    'https://cdn.sanity.io',
    'https://*.sanity.io',
    'https://media.licdn.com',
    'https://avatars.githubusercontent.com',
    'https://img.shields.io',
    'https://badgen.net',
    'https://raw.githubusercontent.com',
    'https://github.com',
    'https://api.securityscorecards.dev',
    'https://codecov.io',
    'https://results.pre-commit.ci',
  ],
  connect: [
    'https://*.sanity.io',
    'https://cdn.sanity.io',
    'https://sanity-cdn.com',
    'https://*.sanity-cdn.com',
    'https://*.upstash.io',
    'https://vitals.vercel-insights.com',
    'https://va.vercel-scripts.com',
    'https://www.google-analytics.com',
    'https://analytics.google.com',
    // Modo local: Hub + Xet CDN. La política que se envía está en lib/security/csp.ts.
    'https://huggingface.co',
    'https://hf.co',
    'https://*.huggingface.co',
    'https://*.hf.co',
  ],
  frames: ['https://giscus.app'],
};

/**
 * User agents sospechosos para bloquear/log
 */
export const SUSPICIOUS_USER_AGENTS = [
  'curl/',
  'wget/',
  'python-requests/',
  'scrapy/',
  'masscan/',
  'nmap',
  'sqlmap',
  'nikto',
];

/**
 * Headers de seguridad recomendados
 */
export const SECURITY_HEADERS = {
  // Prevenir clickjacking
  'X-Frame-Options': 'DENY',

  // Prevenir MIME-sniffing
  'X-Content-Type-Options': 'nosniff',

  // Politica de referrer
  'Referrer-Policy': 'strict-origin-when-cross-origin',

  // XSS auditor legacy deshabilitado (mode=block tenía vulns propias); CSP es la protección real
  'X-XSS-Protection': '0',

  // HSTS (solo produccion)
  ...(process.env.NODE_ENV === 'production' && {
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  }),
} as const;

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
  // Buckets del proxy (4-bucket policy). `lib/rate-limit/policy.ts` es la
  // fuente de verdad — estos valores referencian RATE_LIMIT_BUCKETS, que a su
  // vez puede sobreescribirse con las env vars RATE_LIMIT_* (defaults:
  // page-read 300, page-mutation 100, api-read 120, api-mutation 60 req/min/IP).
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

/**
 * Verifica protección CSRF para requests mutables (POST, PUT, DELETE, PATCH)
 *
 * Implementa verificación de Origin y Referer headers para prevenir
 * Cross-Site Request Forgery attacks.
 *
 * @param request - NextRequest object
 * @returns true si la request es válida, false si es sospechosa
 */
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

  // En desarrollo, validar pero permitir localhost
  // Esto mantiene la seguridad pero permite testing local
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

  // Verificar Origin header (más seguro)
  if (origin) {
    return isAllowedUrlOrigin(origin, allowedOrigins);
  }

  // Fallback a Referer si no hay Origin (algunos browsers legacy)
  if (referer) {
    return isAllowedUrlOrigin(referer, allowedOrigins);
  }

  // Sin Origin ni Referer = rechazar en producción
  return false;
}

/**
 * Response estándar para CSRF inválido
 */
export const CSRF_ERROR_RESPONSE = {
  message: 'Request origin not allowed',
  status: 403,
} as const;

/**
 * Aplica headers de seguridad a una Response
 * Útil para API routes que necesitan headers adicionales
 */
export function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);

  // Aplicar todos los headers de seguridad
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(key, value);
  }

  // Headers adicionales para API responses
  headers.set('Cache-Control', 'no-store, max-age=0');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * Helper para crear respuestas JSON con headers de seguridad
 */
export function secureJsonResponse(data: unknown, init?: ResponseInit): Response {
  const response = new Response(JSON.stringify(data), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });
  return withSecurityHeaders(response);
}
