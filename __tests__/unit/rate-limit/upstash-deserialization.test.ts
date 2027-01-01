import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('Upstash Redis automaticDeserialization & fail-closed behavior', () => {
  it('returns raw JSON strings from getdel so JSON.parse does not fail on coerced objects', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://test-redis.upstash.io');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token');

    const serializedPayload = JSON.stringify({ email: 'user@example.com', reason: 'GDPR' });
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const body = url.includes('/pipeline')
        ? [{ result: serializedPayload }]
        : { result: serializedPayload };
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.resetModules();

    const { createUpstashRedisClient } = await import('@/lib/rate-limit/redis');
    const client = createUpstashRedisClient();
    expect(client).not.toBeNull();

    const claimed = await client?.getdel<string>('data-deletion:hashed-key');
    expect(typeof claimed).toBe('string');
    expect(claimed).toBe(serializedPayload);
    expect(JSON.parse(claimed as string)).toEqual({ email: 'user@example.com', reason: 'GDPR' });
  });

  it('fails closed in production when limiter reports unconfigured reason', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    vi.resetModules();

    const { contactRateLimiter } = await import('@/lib/rate-limit/redis');
    const { safeRateLimit } = await import('@/lib/rate-limit/safe-limit');

    const result = await safeRateLimit(contactRateLimiter, '198.51.100.1', {
      mode: 'fail-closed',
      context: 'contract-test',
    });

    expect(result.success).toBe(false);
    expect(result.unavailable).toBe(true);
  });
});
