import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { safeRateLimit } from '@/lib/rate-limit/safe-limit';
import { verifyCsrf } from '@/lib/security/security-config';

describe('safeRateLimit', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('fails open when mode is fail-open and limiter throws', async () => {
    const result = await safeRateLimit(
      { limit: () => Promise.reject(new Error('Upstash 429')) },
      '127.0.0.1',
      { mode: 'fail-open', context: 'test-open' }
    );
    expect(result.success).toBe(true);
    expect(result.degraded).toBe(true);
  });

  it('fails closed in production when mode is fail-closed and limiter throws or times out', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    const thrown = await safeRateLimit(
      { limit: () => Promise.reject(new Error('Upstash quota exceeded')) },
      '127.0.0.1',
      { mode: 'fail-closed', context: 'test-closed' }
    );
    expect(thrown.success).toBe(false);
    expect(thrown.unavailable).toBe(true);

    const timedOut = await safeRateLimit(
      { limit: async () => ({ success: true, reason: 'timeout' }) },
      '127.0.0.1',
      { mode: 'fail-closed', context: 'test-timeout' }
    );
    expect(timedOut.success).toBe(false);
    expect(timedOut.unavailable).toBe(true);
  });
});

function makeReqWithHeaders(headersInit: Record<string, string>) {
  return { headers: new Headers(headersInit) } as unknown as NextRequest;
}

describe('verifyCsrf strict origin matching', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('rejects Origin: null, localhost in prod, protocol mismatches, and subdomain spoofing', () => {
    vi.stubEnv('NODE_ENV', 'production');

    expect(verifyCsrf(makeReqWithHeaders({ origin: 'null' }))).toBe(false);
    expect(verifyCsrf(makeReqWithHeaders({ origin: 'http://localhost:3000' }))).toBe(false);
    expect(verifyCsrf(makeReqWithHeaders({ origin: 'http://javierzader.com' }))).toBe(false);
    expect(verifyCsrf(makeReqWithHeaders({ origin: 'https://evil.javierzader.com' }))).toBe(false);
    expect(verifyCsrf(makeReqWithHeaders({ origin: 'https://www.javierzader.com' }))).toBe(true);
    expect(verifyCsrf(makeReqWithHeaders({ referer: 'https://javierzader.com/contacto' }))).toBe(
      true
    );
  });
});
