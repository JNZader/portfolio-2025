/**
 * Shared utilities for GDPR API routes
 * Consolidates common patterns: CSRF, rate limiting, token verification
 */

import { type NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { logger } from '@/lib/monitoring/logger';
import { createRateLimiter, getRedisClient } from '@/lib/rate-limit/redis';
import { safeRateLimit } from '@/lib/rate-limit/safe-limit';
import { CSRF_ERROR_RESPONSE, verifyCsrf } from '@/lib/security/security-config';
import { getClientIp } from '@/lib/utils/client-ip';

// Response messages
export const MESSAGES = {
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
} as const;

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
  | { success: true; email: string; body: Record<string, unknown> };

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
  rateLimitPeriod: string
): Promise<VerifyRequestResult> {
  // 1. CSRF Protection
  if (!verifyCsrf(request)) {
    logger.warn('CSRF validation failed', {
      path,
      origin: request.headers.get('origin'),
    });
    return {
      success: false,
      response: NextResponse.json(
        { message: MESSAGES.csrfFailed },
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
        { message: MESSAGES.serviceUnavailable },
        { status: 503, headers: { 'Retry-After': '30' } }
      ),
    };
  }
  if (!ipLimit.success) {
    return {
      success: false,
      response: NextResponse.json({ message: MESSAGES.ipRateLimit }, { status: 429 }),
    };
  }

  // 3. Parse JSON safely & validate body
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        success: false,
        response: NextResponse.json({ message: MESSAGES.invalidData }, { status: 400 }),
      };
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return {
      success: false,
      response: NextResponse.json({ message: MESSAGES.invalidData }, { status: 400 }),
    };
  }

  const validationResult = schema.safeParse(body);

  if (!validationResult.success || !validationResult.data) {
    return {
      success: false,
      response: NextResponse.json(
        { message: MESSAGES.invalidData, errors: validationResult.error?.issues },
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
        { message: MESSAGES.serviceUnavailable },
        { status: 503, headers: { 'Retry-After': '30' } }
      ),
    };
  }
  if (!emailLimit.success) {
    return {
      success: false,
      response: NextResponse.json(
        { message: MESSAGES.emailRateLimit(rateLimitPeriod) },
        { status: 429 }
      ),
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
      response: NextResponse.json({ success: true, message: MESSAGES.emailNotFound }),
    };
  }

  return { success: true, email, body };
}

/**
 * Atomically claim a single-use token. GETDEL prevents two concurrent
 * confirmations from executing the protected operation with the same token.
 */
export async function claimToken<T = string>(token: string, prefix: string): Promise<T | null> {
  return getRedisClient().getdel<T>(`${prefix}:${token}`);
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
  await getRedisClient().set(`${prefix}:${token}`, data, { ex: expirationSeconds, nx: true });
}

/** Store a confirmation token. Redis is required for these security flows. */
export async function storeToken(
  prefix: string,
  token: string,
  data: string,
  expirationSeconds = 900
): Promise<void> {
  await getRedisClient().set(`${prefix}:${token}`, data, { ex: expirationSeconds });
}
