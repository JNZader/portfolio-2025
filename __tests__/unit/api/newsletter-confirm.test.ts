import { beforeEach, describe, expect, it, vi } from 'vitest';

const findFirst = vi.fn();
const updateMany = vi.fn();
const consentLogCreate = vi.fn();

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    subscriber: {
      findFirst: (...args: unknown[]) => findFirst(...args),
      updateMany: (...args: unknown[]) => updateMany(...args),
    },
    consentLog: {
      create: (...args: unknown[]) => consentLogCreate(...args),
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        subscriber: { updateMany: (...args: unknown[]) => updateMany(...args) },
        consentLog: { create: (...args: unknown[]) => consentLogCreate(...args) },
      }),
  },
}));

const sendMock = vi.fn().mockResolvedValue({ data: { id: 'email-id' }, error: null });
vi.mock('@/lib/email/resend', () => ({
  resend: { emails: { send: (...args: unknown[]) => sendMock(...args) } },
  emailConfig: { from: 'noreply@test.dev', to: 'owner@test.dev' },
}));

vi.mock('@/lib/email/templates/NewsletterWelcome', () => ({ default: () => null }));

const limit = vi.fn().mockResolvedValue({ success: true });
vi.mock('@/lib/rate-limit/redis', () => ({
  confirmRateLimiter: { limit: (...args: unknown[]) => limit(...args) },
  getClientIdentifier: vi.fn().mockReturnValue('127.0.0.1'),
}));

vi.mock('@/lib/monitoring/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock('@/lib/config/site-url', () => ({
  getSiteUrl: () => 'https://example.com',
}));

import { NextRequest } from 'next/server';
import { GET, POST } from '@/app/api/newsletter/confirm/route';
import { hashToken } from '@/lib/security/tokens';

const PENDING_SUBSCRIBER = {
  id: 'sub-1',
  email: 'reader@example.com',
  status: 'PENDING',
  confirmToken: hashToken('valid-token'),
  confirmTokenExp: new Date(Date.now() + 60 * 60 * 1000),
  unsubToken: 'unsub-secret',
  consentVersion: '1.0',
};

function getRequestWithToken(token?: string, headers: Record<string, string> = {}) {
  const url = token
    ? `http://localhost/api/newsletter/confirm?token=${token}`
    : 'http://localhost/api/newsletter/confirm';
  return new NextRequest(url, { headers });
}

function postRequestWithToken(token?: string) {
  return new NextRequest('http://localhost/api/newsletter/confirm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: token ? new URLSearchParams({ token }).toString() : '',
  });
}

beforeEach(() => {
  findFirst.mockReset();
  updateMany.mockReset();
  consentLogCreate.mockReset();
  consentLogCreate.mockResolvedValue({});
  sendMock.mockClear();
  limit.mockResolvedValue({ success: true });
});

describe('GET /api/newsletter/confirm', () => {
  it('renders the HTML confirmation form and does NOT confirm the subscription', async () => {
    findFirst.mockResolvedValue(PENDING_SUBSCRIBER);

    const response = await GET(getRequestWithToken('valid-token'));

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');

    const body = await response.text();
    expect(body).toContain('<form method="POST" action="/api/newsletter/confirm">');
    expect(body).toContain('name="token"');
    expect(body).toContain('value="valid-token"');
    expect(body).toContain('Confirmar suscripción');

    expect(findFirst).toHaveBeenCalledWith({
      where: {
        confirmToken: {
          in: [hashToken('valid-token'), 'valid-token'],
        },
      },
    });
    expect(updateMany).not.toHaveBeenCalled();
    expect(consentLogCreate).not.toHaveBeenCalled();
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('does not treat a 64-char SHA-256 hash string as a raw confirm token', async () => {
    findFirst.mockResolvedValue(null);
    const storedDigest = hashToken('secret-token');

    await GET(getRequestWithToken(storedDigest));

    expect(findFirst).toHaveBeenCalledWith({
      where: {
        confirmToken: {
          in: [hashToken(storedDigest)],
        },
      },
    });
  });

  it('renders English strings when Accept-Language prefers English', async () => {
    findFirst.mockResolvedValue(PENDING_SUBSCRIBER);

    const response = await GET(
      getRequestWithToken('valid-token', { 'accept-language': 'en-US,en;q=0.9' })
    );
    const body = await response.text();

    expect(body).toContain('Confirm subscription');
    expect(body).not.toContain('Confirmar suscripción');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('leaves a valid token usable after GET (no mutation burn)', async () => {
    findFirst.mockResolvedValue(PENDING_SUBSCRIBER);
    await GET(getRequestWithToken('valid-token'));

    updateMany.mockResolvedValue({ count: 1 });
    const response = await POST(postRequestWithToken('valid-token'));

    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
  });

  it('HTML-escapes the token value in the hidden input', async () => {
    findFirst.mockResolvedValue(PENDING_SUBSCRIBER);

    const response = await GET(getRequestWithToken('a%22%3E%3Cscript%3E'));
    const body = await response.text();

    expect(body).not.toContain('"><script>');
    expect(body).toContain('&quot;&gt;&lt;script&gt;');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('renders an HTML error page (400) when the token is missing', async () => {
    const response = await GET(getRequestWithToken());

    expect(response.status).toBe(400);
    expect(findFirst).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('renders an HTML error page (404) when the token does not exist', async () => {
    findFirst.mockResolvedValue(null);

    const response = await GET(getRequestWithToken('ghost-token'));

    expect(response.status).toBe(404);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('returns 404 (not confirmable or already-active) for UNSUBSCRIBED or BOUNCED subscribers', async () => {
    findFirst.mockResolvedValueOnce({ ...PENDING_SUBSCRIBER, status: 'UNSUBSCRIBED' });
    expect((await GET(getRequestWithToken('valid-token'))).status).toBe(404);

    findFirst.mockResolvedValueOnce({ ...PENDING_SUBSCRIBER, status: 'BOUNCED' });
    expect((await GET(getRequestWithToken('valid-token'))).status).toBe(404);

    expect(updateMany).not.toHaveBeenCalled();
  });

  it('renders an expired-token page (410) without mutating', async () => {
    vi.useFakeTimers();
    const now = new Date('2026-06-01T12:00:00.000Z');
    vi.setSystemTime(now);

    try {
      findFirst.mockResolvedValue({
        ...PENDING_SUBSCRIBER,
        confirmTokenExp: new Date(now.getTime() - 1000),
      });

      const response = await GET(getRequestWithToken('valid-token'));

      expect(response.status).toBe(410);
      expect(updateMany).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('renders an informational page when the subscription is already active', async () => {
    findFirst.mockResolvedValue({ ...PENDING_SUBSCRIBER, status: 'ACTIVE' });

    const response = await GET(getRequestWithToken('valid-token'));

    expect(response.status).toBe(200);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('returns 429 when rate limited, without any lookup or mutation', async () => {
    limit.mockResolvedValue({ success: false });

    const response = await GET(getRequestWithToken('valid-token'));

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('3600');
    expect(findFirst).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe('POST /api/newsletter/confirm', () => {
  it('confirms atomically inside $transaction, clears confirmToken, logs ConsentLog, and sends welcome email', async () => {
    findFirst.mockResolvedValue(PENDING_SUBSCRIBER);
    updateMany.mockResolvedValue({ count: 1 });

    const response = await POST(postRequestWithToken('valid-token'));

    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: 'sub-1',
        status: 'PENDING',
        confirmToken: PENDING_SUBSCRIBER.confirmToken,
      },
      data: {
        status: 'ACTIVE',
        confirmedAt: expect.any(Date),
        consentGiven: true,
        consentDate: expect.any(Date),
        confirmToken: null,
        confirmTokenExp: null,
      },
    });
    expect(consentLogCreate).toHaveBeenCalledWith({
      data: {
        email: 'reader@example.com',
        consentType: 'NEWSLETTER',
        consentGiven: true,
        ipAddress: '127.0.0.1',
        userAgent: null,
        version: '1.0',
      },
    });
    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(sendMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'reader@example.com' }),
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
  });

  it('returns 400 when the token is missing from the form body', async () => {
    const response = await POST(postRequestWithToken());

    expect(response.status).toBe(400);
    expect(findFirst).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('returns 404 and does not mutate when the token does not exist or subscriber is UNSUBSCRIBED', async () => {
    findFirst.mockResolvedValueOnce(null);
    expect((await POST(postRequestWithToken('ghost-token'))).status).toBe(404);

    findFirst.mockResolvedValueOnce({ ...PENDING_SUBSCRIBER, status: 'UNSUBSCRIBED' });
    expect((await POST(postRequestWithToken('valid-token'))).status).toBe(404);

    expect(updateMany).not.toHaveBeenCalled();
    expect(consentLogCreate).not.toHaveBeenCalled();
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('returns 410 and does not mutate when the token is expired', async () => {
    findFirst.mockResolvedValue({
      ...PENDING_SUBSCRIBER,
      confirmTokenExp: new Date(Date.now() - 60 * 1000),
    });

    const response = await POST(postRequestWithToken('valid-token'));

    expect(response.status).toBe(410);
    expect(updateMany).not.toHaveBeenCalled();
    expect(consentLogCreate).not.toHaveBeenCalled();
  });

  it('single-use confirmToken cannot be replayed after confirmation clears it', async () => {
    findFirst.mockResolvedValueOnce(PENDING_SUBSCRIBER).mockResolvedValueOnce(null);
    updateMany.mockResolvedValueOnce({ count: 1 });

    const first = await POST(postRequestWithToken('valid-token'));
    expect(first.status).toBe(200);
    expect(sendMock).toHaveBeenCalledTimes(1);

    const replay = await POST(postRequestWithToken('valid-token'));
    expect(replay.status).toBe(404);
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it('concurrent-style double transition sends exactly one welcome email and creates one ConsentLog', async () => {
    findFirst.mockResolvedValue(PENDING_SUBSCRIBER);
    updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });

    const [first, second] = await Promise.all([
      POST(postRequestWithToken('valid-token')),
      POST(postRequestWithToken('valid-token')),
    ]);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(updateMany).toHaveBeenCalledTimes(2);
    expect(consentLogCreate).toHaveBeenCalledTimes(1);
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it('returns 429 when rate limited, without mutating', async () => {
    limit.mockResolvedValue({ success: false });

    const response = await POST(postRequestWithToken('valid-token'));

    expect(response.status).toBe(429);
    expect(findFirst).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('still confirms when the welcome email fails', async () => {
    findFirst.mockResolvedValue(PENDING_SUBSCRIBER);
    updateMany.mockResolvedValue({ count: 1 });
    sendMock.mockRejectedValueOnce(new Error('resend down'));

    const response = await POST(postRequestWithToken('valid-token'));

    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
  });

  it('returns a 500 HTML page when the database update throws', async () => {
    findFirst.mockResolvedValue(PENDING_SUBSCRIBER);
    updateMany.mockRejectedValue(new Error('db down'));

    const response = await POST(postRequestWithToken('valid-token'));

    expect(response.status).toBe(500);
    expect(response.headers.get('content-type')).toContain('text/html');
  });
});
