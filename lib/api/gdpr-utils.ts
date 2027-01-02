/**
 * Shared utilities for GDPR API routes
 * Consolidates common patterns: CSRF, rate limiting, token verification
 */

import { type NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { resolveApiLocale, type SupportedApiLocale } from '@/lib/i18n/api-translator';
import { logger } from '@/lib/monitoring/logger';
import { createRateLimiter, getRedisClient } from '@/lib/rate-limit/redis';
import { safeRateLimit } from '@/lib/rate-limit/safe-limit';
import { CSRF_ERROR_RESPONSE, verifyCsrf } from '@/lib/security/security-config';
import { hashToken } from '@/lib/security/tokens';
import { getClientIp } from '@/lib/utils/client-ip';

export class RedisUnavailableError extends Error {
  constructor(message = 'Redis service temporarily unavailable', cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'RedisUnavailableError';
  }
}

export function getGdprMessages(locale: SupportedApiLocale) {
  if (locale === 'en') {
    return {
      csrfFailed: 'Invalid origin. Request rejected.',
      ipRateLimit: 'Too many requests from your IP. Please try again in 1 hour.',
      emailRateLimit: (period: string) => `Too many requests. Please try again in ${period}.`,
      invalidData: 'Invalid request data',
      emailNotFound: 'If that email exists in our system, you will receive a verification link.',
      emailSent: 'We sent you a verification email. Please check your inbox.',
      tokenMissing: 'Token not provided',
      tokenExpired: 'This link has expired or is invalid. Please submit a new request.',
      serverError: 'Error processing request. Please try again later.',
      serviceUnavailable: 'Service temporarily unavailable. Please try again in a few seconds.',
      rateLimitHour: 'Too many attempts. Please try again in 1 hour.',
      notFoundData: 'No data found for this email',
      exportError: 'Error exporting data. Please try again later.',
      deletionError: 'Error deleting data. Please try again later.',
    } as const;
  }

  return {
    csrfFailed: CSRF_ERROR_RESPONSE.message,
    ipRateLimit: 'Demasiadas solicitudes desde tu IP. Intenta de nuevo en 1 hora.',
    emailRateLimit: (period: string) => `Demasiadas solicitudes. Intenta de nuevo ${period}.`,
    invalidData: 'Datos inválidos',
    emailNotFound: 'Si el email existe en nuestro sistema, recibirás un enlace de verificación.',
    emailSent: 'Te enviamos un email de verificación. Revisa tu bandeja de entrada.',
    tokenMissing: 'Token no proporcionado',
    tokenExpired: 'El enlace ha expirado o es inválido. Solicita uno nuevo.',
    serverError: 'Error al procesar la solicitud. Intenta de nuevo más tarde.',
    serviceUnavailable: 'Servicio temporalmente no disponible. Intenta de nuevo en unos segundos.',
    rateLimitHour: 'Demasiadas solicitudes. Intenta de nuevo en 1 hora.',
    notFoundData: 'No se encontraron datos para este email',
    exportError: 'Error al exportar datos. Intenta de nuevo más tarde.',
    deletionError: 'Error al eliminar datos. Intenta de nuevo más tarde.',
  } as const;
}

export function resolveGdprLocale(request: Request, explicit?: unknown): SupportedApiLocale {
  return resolveApiLocale(request, typeof explicit === 'string' ? explicit : null);
}

// Response messages (default ES kept for existing callers/tests)
export const MESSAGES = getGdprMessages('es');

export { getClientIp };

type RateLimitWindow = `${number} ${'s' | 'm' | 'h' | 'd'}`;

/**
 * Create rate limiters for GDPR endpoints
 */
export function createGdprRateLimiters(
  prefix: string,
  emailLimit: number,
  emailWindow: RateLimitWindow
) {
  return {
    ip: createRateLimiter(`${prefix}-ip`, 5, '1 h'),
    email: createRateLimiter(prefix, emailLimit, emailWindow),
  };
}

type VerifyRequestResult =
  | { success: false; response: NextResponse }
  | { success: true; email: string; body: Record<string, unknown>; locale: SupportedApiLocale };

/**
 * Common verification flow for GDPR POST requests:
 * 1. CSRF verification
 * 2. IP rate limiting (fail-closed)
 * 3. Safe JSON parsing & schema validation
 * 4. Email rate limiting (fail-closed, before existence branch)
 * 5. Subscriber existence lookup (anti-enumeration response)
 */
export async function verifyGdprRequest(
  request: NextRequest,
  schema: {
    safeParse: (data: unknown) => {
      success: boolean;
      data?: { email: string };
      error?: { issues: unknown[] };
    };
  },
  rateLimiters: {
    ip: ReturnType<typeof createRateLimiter>;
    email: ReturnType<typeof createRateLimiter>;
  },
  path: string,
  rateLimitPeriod: string | { es: string; en: string }
): Promise<VerifyRequestResult> {
  let locale = resolveGdprLocale(request);
  let msg = getGdprMessages(locale);

  // 1. CSRF Protection
  if (!verifyCsrf(request)) {
    logger.warn('CSRF validation failed', {
      path,
      origin: request.headers.get('origin'),
    });
    return {
      success: false,
      response: NextResponse.json(
        { message: msg.csrfFailed },
        { status: CSRF_ERROR_RESPONSE.status }
      ),
    };
  }

  // 2. IP rate limiting (fail-closed)
  const ip = getClientIp(request);
  const ipLimit = await safeRateLimit(rateLimiters.ip, ip, {
    mode: 'fail-closed',
    context: `${path}:ip`,
  });
  if (ipLimit.unavailable) {
    return {
      success: false,
      response: NextResponse.json(
        { message: msg.serviceUnavailable },
        { status: 503, headers: { 'Retry-After': '30' } }
      ),
    };
  }
  if (!ipLimit.success) {
    return {
      success: false,
      response: NextResponse.json({ message: msg.ipRateLimit }, { status: 429 }),
    };
  }

  // 3. Parse JSON safely & validate body
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        success: false,
        response: NextResponse.json({ message: msg.invalidData }, { status: 400 }),
      };
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return {
      success: false,
      response: NextResponse.json({ message: msg.invalidData }, { status: 400 }),
    };
  }

  if (body.locale) {
    locale = resolveGdprLocale(request, body.locale);
    msg = getGdprMessages(locale);
  }

  const validationResult = schema.safeParse(body);

  if (!validationResult.success || !validationResult.data) {
    return {
      success: false,
      response: NextResponse.json(
        { message: msg.invalidData, errors: validationResult.error?.issues },
        { status: 400 }
      ),
    };
  }

  const { email } = validationResult.data;

  // 4. Email rate limiting — runs REGARDLESS of subscriber existence.
  const emailLimit = await safeRateLimit(rateLimiters.email, email, {
    mode: 'fail-closed',
    context: `${path}:email`,
  });
  if (emailLimit.unavailable) {
    return {
      success: false,
      response: NextResponse.json(
        { message: msg.serviceUnavailable },
        { status: 503, headers: { 'Retry-After': '30' } }
      ),
    };
  }
  if (!emailLimit.success) {
    const periodText =
      typeof rateLimitPeriod === 'string' ? rateLimitPeriod : rateLimitPeriod[locale];
    return {
      success: false,
      response: NextResponse.json({ message: msg.emailRateLimit(periodText) }, { status: 429 }),
    };
  }

  // 5. Verify subscriber exists (without revealing).
  const subscriber = await prisma.subscriber.findUnique({
    where: { email },
    select: { id: true },
  });
  if (!subscriber) {
    return {
      success: false,
      response: NextResponse.json({ success: true, message: msg.emailNotFound }),
    };
  }

  return { success: true, email, body, locale };
}

function gdprTokenKey(prefix: string, token: string): string {
  return `${prefix}:${hashToken(token)}`;
}

async function runRedisTokenOp<T>(
  operation: (client: ReturnType<typeof getRedisClient>) => Promise<T>
): Promise<T> {
  let client: ReturnType<typeof getRedisClient>;
  try {
    client = getRedisClient();
  } catch (error) {
    throw new RedisUnavailableError('Redis client is not configured', error);
  }
  try {
    return await operation(client);
  } catch (error) {
    throw new RedisUnavailableError('Redis token operation failed', error);
  }
}

/**
 * Atomically claim a single-use token. GETDEL prevents two concurrent
 * confirmations from executing the protected operation with the same token.
 */
export async function claimToken<T = string>(token: string, prefix: string): Promise<T | null> {
  return runRedisTokenOp((client) => client.getdel<T>(gdprTokenKey(prefix, token)));
}

/**
 * Restore a claimed token after a retryable downstream failure. The shorter
 * TTL limits exposure while giving the user a practical retry window.
 */
export async function restoreToken(
  prefix: string,
  token: string,
  data: string,
  expirationSeconds = 300
): Promise<void> {
  await runRedisTokenOp((client) =>
    client.set(gdprTokenKey(prefix, token), data, { ex: expirationSeconds, nx: true })
  );
}

/** Store a confirmation token. Redis is required for these security flows. */
export async function storeToken(
  prefix: string,
  token: string,
  data: string,
  expirationSeconds = 900
): Promise<void> {
  await runRedisTokenOp((client) =>
    client.set(gdprTokenKey(prefix, token), data, { ex: expirationSeconds })
  );
}
