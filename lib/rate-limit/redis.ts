import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { logger } from '@/lib/monitoring/logger';
import { getClientIp } from '@/lib/utils/client-ip';
import { visualRandomInt } from '@/lib/utils/visual-random';

export { safeRateLimit } from './safe-limit';

/**
 * Check if Redis is properly configured
 * In CI/testing, we use a no-op rate limiter
 */
const isRedisConfigured =
  process.env.UPSTASH_REDIS_REST_URL &&
  process.env.UPSTASH_REDIS_REST_TOKEN &&
  !process.env.UPSTASH_REDIS_REST_URL.includes('dummy');

if (!isRedisConfigured && process.env.NODE_ENV === 'production') {
  logger.error(
    'Upstash Redis is not configured in production; rate limiting fell back to noop',
    undefined,
    {
      service: 'redis',
      action: 'init',
    }
  );
}

export function createUpstashRedisClient(): Redis | null {
  if (!isRedisConfigured) return null;
  return new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL as string,
    token: process.env.UPSTASH_REDIS_REST_TOKEN as string,
    automaticDeserialization: false,
    retry: {
      retries: 2,
      backoff: (attempt) => Math.min(1000, 50 * 2 ** attempt + visualRandomInt(50)),
    },
    signal: () => AbortSignal.timeout(2_500),
  });
}

/**
 * Lightweight Redis client for middleware (`proxy.ts`) with a tighter timeout
 * budget so transient Upstash outages cannot stall page requests.
 */
export function createProxyRedisClient(): Redis | null {
  if (!isRedisConfigured) return null;
  return new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL as string,
    token: process.env.UPSTASH_REDIS_REST_TOKEN as string,
    automaticDeserialization: false,
    retry: {
      retries: 1,
      backoff: (attempt) => Math.min(500, 50 * 2 ** attempt + visualRandomInt(50)),
    },
    signal: () => AbortSignal.timeout(1_500),
  });
}

/**
 * Cliente Redis de Upstash
 * Only created if properly configured
 */
export const redis = createUpstashRedisClient();

/**
 * No-op rate limiter for CI/testing
 * Always allows requests
 */
const noopRateLimiter = {
  limit: async () => ({
    success: true,
    limit: 1000,
    remaining: 999,
    reset: Date.now() + 60000,
    reason: 'unconfigured' as const,
  }),
};

/**
 * Helper to get Redis client or throw if not configured
 * Use this when Redis is required (not for rate limiting)
 */
export function getRedisClient() {
  if (!redis) {
    throw new Error(
      'Redis is not configured. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.'
    );
  }
  return redis;
}

/**
 * Helper to safely use Redis operations
 * Returns null if Redis is not configured
 */
export async function safeRedisOp<T>(operation: (client: Redis) => Promise<T>): Promise<T | null> {
  if (!redis) return null;
  return operation(redis);
}

/**
 * Rate limiter: 3 emails cada 10 minutos por IP (100 en dev)
 * Balance ideal para producción: previene spam sin frustrar usuarios legítimos
 */
export const contactRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(process.env.NODE_ENV === 'development' ? 100 : 3, '10 m'),
      analytics: true,
      prefix: 'ratelimit:contact',
    })
  : noopRateLimiter;

/**
 * Helper para obtener identificador del cliente
 * Delega en el resolver centralizado (@/lib/utils/client-ip), que confía en
 * los headers de Vercel y NO en el primer x-forwarded-for (spoofeable).
 */
export function getClientIdentifier(request: Request): string {
  return getClientIp(request);
}

/**
 * Rate limiter para newsletter: 5 suscripciones por hora por IP (100 en dev)
 */
export const newsletterRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(process.env.NODE_ENV === 'development' ? 100 : 5, '1 h'),
      analytics: true,
      prefix: 'ratelimit:newsletter',
    })
  : noopRateLimiter;

/**
 * Rate limiter para unsubscribe: 10 requests por hora por IP
 * Previene enumeración de tokens
 */
export const unsubscribeRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(process.env.NODE_ENV === 'development' ? 100 : 10, '1 h'),
      analytics: true,
      prefix: 'ratelimit:unsubscribe',
    })
  : noopRateLimiter;

/**
 * Rate limiter para resume/CV download: 10 por hora por IP
 * Previene DoS y scraping en endpoint de generación de PDF
 */
export const RESUME_RATE_LIMIT = { max: 10, window: '1 h' } as const;

export const resumeRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(
        process.env.NODE_ENV === 'development' ? 100 : RESUME_RATE_LIMIT.max,
        RESUME_RATE_LIMIT.window
      ),
      analytics: true,
      prefix: 'ratelimit:resume',
    })
  : noopRateLimiter;

/**
 * Rate limiter for published Q&A: 10 requests per 10 minutes per IP (100 in dev).
 * Separate from the proxy bucket so Gemini cannot be drained by ordinary page traffic.
 */
export const QA_RATE_LIMIT = { max: 10, window: '10 m' } as const;

export const qaRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(
        process.env.NODE_ENV === 'development' ? 100 : QA_RATE_LIMIT.max,
        QA_RATE_LIMIT.window
      ),
      analytics: true,
      prefix: 'ratelimit:qa',
    })
  : noopRateLimiter;

/**
 * Rate limiter para confirmaciones (newsletter, GDPR): 20 por hora por IP
 * Previene enumeración de tokens de confirmación
 */
export const confirmRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(process.env.NODE_ENV === 'development' ? 100 : 20, '1 h'),
      analytics: true,
      prefix: 'ratelimit:confirm',
    })
  : noopRateLimiter;

/**
 * Factory function para crear rate limiters personalizados
 * Centraliza la configuración y facilita mantenimiento
 * Returns noop limiter if Redis is not configured
 */
export function createRateLimiter(
  prefix: string,
  max: number,
  window: `${number} ${'s' | 'm' | 'h' | 'd'}`
): Ratelimit | typeof noopRateLimiter {
  if (!redis) return noopRateLimiter;

  return new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(process.env.NODE_ENV === 'development' ? 100 : max, window),
    analytics: true,
    prefix: `ratelimit:${prefix}`,
  });
}
