import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const subscriberFindUnique = vi.fn();
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    subscriber: {
      findUnique: (...args: unknown[]) => subscriberFindUnique(...args),
    },
  },
}));

const redisSet = vi.fn().mockResolvedValue('OK');
const redisGetdel = vi.fn();
const ipLimit = vi.fn().mockResolvedValue({ success: true });
const emailLimit = vi.fn().mockResolvedValue({ success: true });

vi.mock('@/lib/rate-limit/redis', () => ({
  createRateLimiter: (prefix: string) => ({
    limit: (...args: unknown[]) => (prefix.endsWith('-ip') ? ipLimit(...args) : emailLimit(...args)),
  }),
  getRedisClient: () => ({
    set: (...args: unknown[]) => redisSet(...args),
    getdel: (...args: unknown[]) => redisGetdel(...args),
  }),
}));

const sendMock = vi.fn().mockResolvedValue({ data: { id: 'email-id' }, error: null });
vi.mock('@/lib/email/resend', () => ({
  resend: { emails: { send: (...args: unknown[]) => sendMock(...args) } },
}));

vi.mock('@/lib/security/security-config', () => ({
  CSRF_ERROR_RESPONSE: { status: 403, message: 'Forbidden' },
  verifyCsrf: () => true,
}));

vi.mock('@/lib/config/site-url', () => ({ getSiteUrl: () => 'https://example.com' }));
vi.mock('@/lib/monitoring/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const purgeMock = vi.fn().mockResolvedValue({ purgedCount: 3, cutoffIso: '2026-06-01T00:00:00.000Z' });
vi.mock('@/lib/services/gdpr', () => ({
  purgeExpiredUnsubscribedSubscribers: (...args: unknown[]) => purgeMock(...args),
}));

import { GET as cronRetentionGet } from '@/app/api/cron/gdpr-retention/route';
import { POST as dataDeletionPost } from '@/app/api/data-deletion/route';
import { POST as dataExportPost } from '@/app/api/data-export/route';

describe('GDPR POST endpoints & retention cron', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ipLimit.mockResolvedValue({ success: true });
    emailLimit.mockResolvedValue({ success: true });
    sendMock.mockResolvedValue({ data: { id: 'email-id' }, error: null });
  });

  it('POST /api/data-export returns 400 instead of 500 on malformed JSON body', async () => {
    const req = new NextRequest('http://localhost/api/data-export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });

    const res = await dataExportPost(req);
    expect(res.status).toBe(400);
    expect(subscriberFindUnique).not.toHaveBeenCalled();
  });

  it('POST /api/data-export enforces max email length 254 via Zod', async () => {
    const longEmail = `${'a'.repeat(250)}@example.com`;
    const req = new NextRequest('http://localhost/api/data-export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: longEmail }),
    });

    const res = await dataExportPost(req);
    expect(res.status).toBe(400);
  });

  it('POST /api/data-export stores token and returns generic message without leaking existence', async () => {
    subscriberFindUnique.mockResolvedValueOnce({ id: 'sub-1' }).mockResolvedValueOnce(null);

    const existingReq = new NextRequest('http://localhost/api/data-export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'exists@example.com' }),
    });
    const ghostReq = new NextRequest('http://localhost/api/data-export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ghost@example.com' }),
    });

    const res1 = await dataExportPost(existingReq);
    const res2 = await dataExportPost(ghostReq);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(await res1.json()).toEqual(await res2.json());
    expect(redisSet).toHaveBeenCalledTimes(1);
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it('POST /api/data-export still returns generic 200 if resend throws (no existence oracle)', async () => {
    subscriberFindUnique.mockResolvedValueOnce({ id: 'sub-1' });
    sendMock.mockRejectedValueOnce(new Error('Resend timeout'));

    const req = new NextRequest('http://localhost/api/data-export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'exists@example.com' }),
    });

    const res = await dataExportPost(req);
    expect(res.status).toBe(200);
  });

  it('POST /api/data-export returns 503 when Redis is unavailable', async () => {
    subscriberFindUnique.mockResolvedValueOnce({ id: 'sub-1' });
    redisSet.mockRejectedValueOnce(new Error('ECONNREFUSED'));

    const req = new NextRequest('http://localhost/api/data-export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'exists@example.com' }),
    });

    const res = await dataExportPost(req);
    expect(res.status).toBe(503);
  });

  it('POST /api/data-deletion sends escaped deletion verification email', async () => {
    subscriberFindUnique.mockResolvedValueOnce({ id: 'sub-1' });

    const req = new NextRequest('http://localhost/api/data-deletion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'user@example.com',
        confirmation: true,
        reason: '<script>xss</script>',
      }),
    });

    const res = await dataDeletionPost(req);
    expect(res.status).toBe(200);
    expect(sendMock).toHaveBeenCalledTimes(1);
    const { html } = sendMock.mock.calls[0][0] as { html: string };
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('GET /api/cron/gdpr-retention verifies CRON_SECRET and triggers 30-day purge', async () => {
    const prevSecret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = 'cron-top-secret';

    try {
      const unauth = await cronRetentionGet(new NextRequest('http://localhost/api/cron/gdpr-retention'));
      expect(unauth.status).toBe(401);

      const authRes = await cronRetentionGet(
        new NextRequest('http://localhost/api/cron/gdpr-retention', {
          headers: { authorization: 'Bearer cron-top-secret' },
        })
      );
      expect(authRes.status).toBe(200);
      expect(purgeMock).toHaveBeenCalledWith(30);
    } finally {
      if (prevSecret === undefined) {
        delete process.env.CRON_SECRET;
      } else {
        process.env.CRON_SECRET = prevSecret;
      }
    }
  });
});
