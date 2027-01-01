import { timingSafeEqual } from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/monitoring/logger';
import { purgeExpiredUnsubscribedSubscribers } from '@/lib/services/gdpr';

export const maxDuration = 60;

function isAuthorizedCron(request: NextRequest, expectedSecret: string): boolean {
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return false;
  }

  const provided = authHeader.slice('Bearer '.length);
  const expectedBuf = Buffer.from(expectedSecret, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.byteLength !== providedBuf.byteLength) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    logger.error('CRON_SECRET not configured for GDPR retention cron');
    return NextResponse.json({ error: 'CRON_SECRET not configured' }, { status: 503 });
  }

  if (!isAuthorizedCron(request, cronSecret)) {
    logger.warn('Unauthorized GDPR retention cron call');
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await purgeExpiredUnsubscribedSubscribers(30);
    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  } catch (error) {
    logger.error('GDPR retention cron failed', error as Error);
    return NextResponse.json({ error: 'Failed to run GDPR retention purge' }, { status: 500 });
  }
}
