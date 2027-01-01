import { beforeEach, describe, expect, it, vi } from 'vitest';

const findUnique = vi.fn();
const updateMany = vi.fn();
const consentLogCreate = vi.fn();

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    subscriber: {
      findUnique: (...args: unknown[]) => findUnique(...args),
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

const limit = vi.fn().mockResolvedValue({ success: true });
vi.mock('@/lib/rate-limit/redis', () => ({
  unsubscribeRateLimiter: { limit: (...args: unknown[]) => limit(...args) },
  getClientIdentifier: vi.fn().mockReturnValue('127.0.0.1'),
}));

vi.mock('@/lib/monitoring/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { NextRequest } from 'next/server';
import { GET, POST } from '@/app/api/newsletter/unsubscribe/route';
import { buildUnsubscribeToken } from '@/lib/security/tokens';

const ACTIVE_SUBSCRIBER = {
  id: 'sub-1',
  email: 'reader@example.com',
  status: 'ACTIVE',
  unsubToken: 'valid-token',
  consentVersion: '1.0',
};

function getRequestWithToken(token?: string, headers: Record<string, string> = {}) {
  const url = token
    ? `http://localhost/api/newsletter/unsubscribe?token=${token}`
    : 'http://localhost/api/newsletter/unsubscribe';
  return new NextRequest(url, { headers });
}

function postRequestWithToken(token?: string) {
  return new NextRequest('http://localhost/api/newsletter/unsubscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: token ? new URLSearchParams({ token }).toString() : '',
  });
}

beforeEach(() => {
  findUnique.mockReset();
  updateMany.mockReset();
  consentLogCreate.mockReset();
  consentLogCreate.mockResolvedValue({});
  limit.mockResolvedValue({ success: true });
});

describe('GET /api/newsletter/unsubscribe', () => {
  it('renders the HTML confirmation form and does NOT unsubscribe', async () => {
    findUnique.mockResolvedValue(ACTIVE_SUBSCRIBER);

    const response = await GET(getRequestWithToken('valid-token'));

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');

    const body = await response.text();
    expect(body).toContain('<form method="POST" action="/api/newsletter/unsubscribe">');
    expect(body).toContain('name="token"');
    expect(body).toContain('value="valid-token"');

    expect(updateMany).not.toHaveBeenCalled();
    expect(consentLogCreate).not.toHaveBeenCalled();
  });

  it('verifies HMAC-signed unsubscribe tokens and rejects forged signatures', async () => {
    const signed = buildUnsubscribeToken(ACTIVE_SUBSCRIBER.id, ACTIVE_SUBSCRIBER.unsubToken);
    findUnique.mockResolvedValue(ACTIVE_SUBSCRIBER);

    const validRes = await GET(getRequestWithToken(signed));
    expect(validRes.status).toBe(200);
    expect(findUnique).toHaveBeenCalledWith({ where: { id: 'sub-1' } });

    const forged = `${ACTIVE_SUBSCRIBER.id}.${'0'.repeat(64)}`;
    const forgedRes = await GET(getRequestWithToken(forged));
    expect(forgedRes.status).toBe(404);
  });

  it('renders English strings when Accept-Language prefers English', async () => {
    findUnique.mockResolvedValue(ACTIVE_SUBSCRIBER);

    const response = await GET(
      getRequestWithToken('valid-token', { 'accept-language': 'en-US,en;q=0.9' })
    );
    const body = await response.text();

    expect(body).toContain('Confirm unsubscribe');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('leaves a valid token usable after GET (no mutation burn)', async () => {
    findUnique.mockResolvedValue(ACTIVE_SUBSCRIBER);
    await GET(getRequestWithToken('valid-token'));

    updateMany.mockResolvedValue({ count: 1 });
    const response = await POST(postRequestWithToken('valid-token'));

    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
  });

  it('HTML-escapes the token value in the hidden input', async () => {
    findUnique.mockResolvedValue(ACTIVE_SUBSCRIBER);

    const response = await GET(getRequestWithToken('a%22%3E%3Cscript%3E'));
    const body = await response.text();

    expect(body).not.toContain('"><script>');
    expect(body).toContain('&quot;&gt;&lt;script&gt;');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('renders an HTML error page (400) when the token is missing', async () => {
    const response = await GET(getRequestWithToken());

    expect(response.status).toBe(400);
    expect(findUnique).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('renders an HTML error page (404) when the subscription does not exist', async () => {
    findUnique.mockResolvedValue(null);

    const response = await GET(getRequestWithToken('ghost-token'));

    expect(response.status).toBe(404);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('renders an informational page when already unsubscribed', async () => {
    findUnique.mockResolvedValue({ ...ACTIVE_SUBSCRIBER, status: 'UNSUBSCRIBED' });

    const response = await GET(getRequestWithToken('valid-token'));

    expect(response.status).toBe(200);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('returns 429 when rate limited, without any lookup or mutation', async () => {
    limit.mockResolvedValue({ success: false });

    const response = await GET(getRequestWithToken('valid-token'));

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('3600');
    expect(findUnique).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe('POST /api/newsletter/unsubscribe', () => {
  it('unsubscribes atomically inside $transaction, revokes consentGiven, and logs ConsentLog', async () => {
    findUnique.mockResolvedValue(ACTIVE_SUBSCRIBER);
    updateMany.mockResolvedValue({ count: 1 });

    const response = await POST(postRequestWithToken('valid-token'));

    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'sub-1', status: { in: ['PENDING', 'ACTIVE'] } },
      data: {
        status: 'UNSUBSCRIBED',
        unsubscribedAt: expect.any(Date),
        consentGiven: false,
        allowMarketing: false,
        consentDate: expect.any(Date),
        confirmToken: null,
        confirmTokenExp: null,
      },
    });
    expect(consentLogCreate).toHaveBeenCalledWith({
      data: {
        email: 'reader@example.com',
        consentType: 'NEWSLETTER',
        consentGiven: false,
        ipAddress: '127.0.0.1',
        userAgent: null,
        version: '1.0',
      },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
  });

  it('returns 400 when the token is missing from the form body', async () => {
    const response = await POST(postRequestWithToken());

    expect(response.status).toBe(400);
    expect(findUnique).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('returns 404 and does not mutate when the subscription does not exist', async () => {
    findUnique.mockResolvedValue(null);

    const response = await POST(postRequestWithToken('ghost-token'));

    expect(response.status).toBe(404);
    expect(updateMany).not.toHaveBeenCalled();
    expect(consentLogCreate).not.toHaveBeenCalled();
  });

  it('preserves BOUNCED/COMPLAINED suppression status instead of switching to UNSUBSCRIBED', async () => {
    findUnique.mockResolvedValue({ ...ACTIVE_SUBSCRIBER, status: 'BOUNCED' });
    updateMany.mockResolvedValue({ count: 1 });

    const response = await POST(postRequestWithToken('valid-token'));

    expect(response.status).toBe(200);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'sub-1', status: { in: ['BOUNCED', 'COMPLAINED'] } },
      data: {
        consentGiven: false,
        allowMarketing: false,
        consentDate: expect.any(Date),
        confirmToken: null,
        confirmTokenExp: null,
      },
    });
  });

  it('does not mutate again when already unsubscribed', async () => {
    findUnique.mockResolvedValue({ ...ACTIVE_SUBSCRIBER, status: 'UNSUBSCRIBED' });

    const response = await POST(postRequestWithToken('valid-token'));

    expect(response.status).toBe(200);
    expect(updateMany).not.toHaveBeenCalled();
    expect(consentLogCreate).not.toHaveBeenCalled();
  });

  it('handles concurrent double unsubscribe cleanly without duplicate ConsentLog', async () => {
    findUnique.mockResolvedValue(ACTIVE_SUBSCRIBER);
    updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });

    const [first, second] = await Promise.all([
      POST(postRequestWithToken('valid-token')),
      POST(postRequestWithToken('valid-token')),
    ]);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(consentLogCreate).toHaveBeenCalledTimes(1);
  });

  it('returns 429 when rate limited, without mutating', async () => {
    limit.mockResolvedValue({ success: false });

    const response = await POST(postRequestWithToken('valid-token'));

    expect(response.status).toBe(429);
    expect(findUnique).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('returns a 500 HTML page when the database update throws', async () => {
    findUnique.mockResolvedValue(ACTIVE_SUBSCRIBER);
    updateMany.mockRejectedValue(new Error('db down'));

    const response = await POST(postRequestWithToken('valid-token'));

    expect(response.status).toBe(500);
    expect(response.headers.get('content-type')).toContain('text/html');
  });
});
