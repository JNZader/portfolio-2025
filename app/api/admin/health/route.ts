import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { resend } from '@/lib/email/resend';
import { logger } from '@/lib/monitoring/logger';
import { getRedisClient } from '@/lib/rate-limit/redis';
import packageJson from '@/package.json';

// Cache control header for health responses
const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-cache, no-store, must-revalidate',
};

// Helper: Check database connection with short deadline
async function checkDatabaseHealth(): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Database health check timed out')), 2_000);
      }),
    ]);
    return 'ok';
  } catch (dbError) {
    logger.error('Health check: Database connection failed', dbError as Error);
    return 'error';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Helper: Check Upstash Redis connectivity (fail-closed dependency for forms/GDPR/QA in prod)
async function checkRedisHealth(): Promise<string> {
  const client = getRedisClient();
  if (!client) {
    return process.env.NODE_ENV === 'production' ? 'not_configured' : 'ok';
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      client.ping(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Redis health check timed out')), 1_500);
      }),
    ]);
    return 'ok';
  } catch (redisError) {
    logger.error('Health check: Redis ping failed', redisError as Error);
    return 'error';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Helper: Check email configuration presence (does not hit Resend API)
function checkEmailHealth(): string {
  try {
    if (process.env.RESEND_API_KEY && resend) {
      return 'ok';
    }
    return 'not_configured';
  } catch (emailError) {
    logger.error('Health check: Email service check failed', emailError as Error);
    return 'error';
  }
}

// Helper: Check critical environment configuration (boolean presence only)
function checkEnvConfig(): string {
  const envChecks = {
    sentry: !!process.env.NEXT_PUBLIC_SENTRY_DSN,
    resend: !!process.env.RESEND_API_KEY,
    database: !!process.env.DATABASE_URL,
    upstash_redis: !!(
      process.env.UPSTASH_REDIS_REST_URL &&
      process.env.UPSTASH_REDIS_REST_TOKEN &&
      !process.env.UPSTASH_REDIS_REST_URL.includes('dummy')
    ),
    auth_secret: !!process.env.AUTH_SECRET,
    cron_secret: !!process.env.CRON_SECRET,
    sanity: !!process.env.NEXT_PUBLIC_SANITY_PROJECT_ID,
    gemini_ai: !!process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    github_oauth: !!(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
  };
  return Object.values(envChecks).every(Boolean) ? 'ok' : 'partial';
}

// Helper: Build health response object
function buildHealthResponse(services: Record<string, string>, duration: number) {
  const redisHealthy =
    services.redis === 'ok' ||
    (services.redis === 'not_configured' && process.env.NODE_ENV !== 'production');
  const isHealthy = services.database === 'ok' && services.email === 'ok' && redisHealthy;

  if (!isHealthy) {
    logger.warn('Health check: System degraded', { services });
  }

  return {
    isHealthy,
    response: {
      status: isHealthy ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      version: packageJson.version,
      environment:
        process.env.VERCEL_ENV ??
        process.env.NEXT_PUBLIC_VERCEL_ENV ??
        process.env.NODE_ENV ??
        'development',
      uptime: process.uptime(),
      responseTime: `${Math.round(duration)}ms`,
      services,
    },
  };
}

// Helper: Build error response
function buildErrorResponse(duration: number) {
  return {
    status: 'unhealthy',
    timestamp: new Date().toISOString(),
    responseTime: `${Math.round(duration)}ms`,
    error: 'Internal error checking system health',
  };
}

/**
 * GET /api/admin/health
 * Endpoint protegido que devuelve información detallada del sistema
 * Solo accesible por administradores autenticados
 */
export async function GET() {
  const startTime = performance.now();
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  if (!session.user.isAdmin) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  }

  try {
    // Check all critical dependencies in parallel
    const [database, redis] = await Promise.all([checkDatabaseHealth(), checkRedisHealth()]);
    const services: Record<string, string> = {
      database,
      redis,
      email: checkEmailHealth(),
      env_config: checkEnvConfig(),
    };

    // Build and return response
    const duration = performance.now() - startTime;
    const { isHealthy, response } = buildHealthResponse(services, duration);

    return NextResponse.json(response, {
      status: isHealthy ? 200 : 503,
      headers: NO_CACHE_HEADERS,
    });
  } catch (error) {
    logger.error('Health check: Unexpected error', error as Error);
    const duration = performance.now() - startTime;

    return NextResponse.json(buildErrorResponse(duration), {
      status: 503,
      headers: NO_CACHE_HEADERS,
    });
  }
}
