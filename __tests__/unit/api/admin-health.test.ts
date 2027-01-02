import { beforeEach, describe, expect, it, vi } from 'vitest';

const { authMock, queryRawMock, loggerErrorMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  queryRawMock: vi.fn(),
  loggerErrorMock: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({ auth: authMock }));
vi.mock('@/lib/db/prisma', () => ({ prisma: { $queryRaw: queryRawMock } }));
vi.mock('@/lib/email/resend', () => ({ resend: null }));
vi.mock('@/lib/monitoring/logger', () => ({
  logger: { error: loggerErrorMock, warn: vi.fn(), info: vi.fn() },
}));
vi.mock('@/lib/rate-limit/redis', () => ({ redis: null }));

import { GET } from '@/app/api/admin/health/route';

describe('GET /api/admin/health', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockResolvedValue({ user: { email: 'admin@example.com', isAdmin: true } });
    queryRawMock.mockResolvedValue([{ '?column?': 1 }]);
  });

  it('reports redis as not_configured with per-service payload instead of crashing when redis is null in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    try {
      const response = await GET();
      const body = await response.json();

      expect(response.status).toBe(503);
      expect(body.services).toMatchObject({
        database: 'ok',
        redis: 'not_configured',
      });
      expect(body.error).toBeUndefined();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
