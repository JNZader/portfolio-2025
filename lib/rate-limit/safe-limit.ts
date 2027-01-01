import { logger } from '@/lib/monitoring/logger';

export interface RateLimitLikeResult {
  success: boolean;
  remaining?: number;
  reset?: number;
  reason?: string;
}

export interface RateLimitLike {
  limit: (identifier: string) => Promise<RateLimitLikeResult>;
}

export interface SafeRateLimitResult {
  success: boolean;
  remaining: number;
  reset?: number;
  degraded?: boolean;
  unavailable?: boolean;
}

export function isRedisUnavailableError(error: unknown): boolean {
  return error instanceof Error && error.name === 'RedisUnavailableError';
}

/**
 * Executes a rate-limiter check safely without letting Upstash transport or
 * quota errors crash the calling route/proxy with an unhandled 500.
 */
export async function safeRateLimit(
  limiter: RateLimitLike,
  identifier: string,
  options: { mode: 'fail-open' | 'fail-closed'; context: string }
): Promise<SafeRateLimitResult> {
  const fallbackReset = Date.now() + 30_000;
  try {
    const result = await limiter.limit(identifier);
    if (result.reason === 'timeout' || result.reason === 'unconfigured') {
      logger.error(`Rate limit ${result.reason} (${options.context})`, undefined, {
        context: options.context,
        mode: options.mode,
        reason: result.reason,
      });
      if (options.mode === 'fail-closed' && process.env.NODE_ENV === 'production') {
        return { success: false, remaining: 0, reset: fallbackReset, unavailable: true };
      }
      return {
        success: true,
        remaining: result.remaining ?? 0,
        reset: result.reset,
        degraded: true,
      };
    }

    return {
      success: result.success,
      remaining: result.remaining ?? 0,
      reset: result.reset,
    };
  } catch (error) {
    logger.error(`Rate limit error (${options.context})`, error as Error, {
      context: options.context,
      mode: options.mode,
    });
    if (options.mode === 'fail-closed' && process.env.NODE_ENV === 'production') {
      return { success: false, remaining: 0, reset: fallbackReset, unavailable: true };
    }
    return { success: true, remaining: 0, reset: fallbackReset, degraded: true };
  }
}
