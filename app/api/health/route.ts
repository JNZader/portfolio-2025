import { type NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { logger } from '@/lib/monitoring/logger';
import { createRateLimiter, getClientIdentifier } from '@/lib/rate-limit/redis';
import { safeRateLimit } from '@/lib/rate-limit/safe-limit';

// Rate limiter: 30 requests per minute per IP (prevent health check abuse)
const healthRateLimiter = createRateLimiter('health', 30, '1 m');

/**
 * GET /api/health
 * Endpoint público de health check con información mínima
 * Para información detallada, usar /api/admin/health (requiere autenticación)
 */
export async function GET(request: NextRequest) {
  // Rate limiting (fail-open: health probe debe seguir reportando DB 200/503 si Redis cae)
  const clientId = getClientIdentifier(request);
  const { success } = await safeRateLimit(healthRateLimiter, clientId, {
    mode: 'fail-open',
    context: 'api/health',
  });

  if (!success) {
    return NextResponse.json(
      { status: 'rate_limited', message: 'Too many requests' },
      { status: 429, headers: { 'Retry-After': '60' } }
    );
  }
  const startTime = performance.now();

  try {
    // Solo verificar conexión a base de datos con timeout corto (información mínima)
    let dbStatus = 'ok';
    let dbErrorReason: string | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        prisma.$queryRaw`SELECT 1`,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Database health check timed out')), 2_000);
        }),
      ]);
    } catch (dbError) {
      dbStatus = 'error';
      dbErrorReason = dbError instanceof Error ? dbError.message : 'Database check failed';
    } finally {
      if (timer) clearTimeout(timer);
    }

    const isHealthy = dbStatus === 'ok';
    const duration = performance.now() - startTime;

    // Respuesta pública mínima - sin exponer detalles internos
    const response = {
      status: isHealthy ? 'healthy' : 'unhealthy',
      timestamp: new Date().toISOString(),
      responseTime: `${Math.round(duration)}ms`,
    };

    if (!isHealthy) {
      logger.warn('Health check: System unhealthy', {
        service: 'health',
        duration: Math.round(duration),
        reason: dbErrorReason,
      });
    }

    return NextResponse.json(response, {
      status: isHealthy ? 200 : 503,
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (error) {
    logger.error('Health check: Unexpected error', error as Error);

    const duration = performance.now() - startTime;

    return NextResponse.json(
      {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        responseTime: `${Math.round(duration)}ms`,
      },
      {
        status: 503,
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
      }
    );
  }
}
