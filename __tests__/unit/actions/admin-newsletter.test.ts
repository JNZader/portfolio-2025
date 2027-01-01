import { beforeEach, describe, expect, it, vi } from 'vitest';

const authMock = vi.fn();
vi.mock('@/lib/auth', () => ({
  auth: () => authMock(),
}));

const findMany = vi.fn();
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    subscriber: {
      findMany: (...args: unknown[]) => findMany(...args),
    },
  },
}));

const sendMock = vi.fn();
vi.mock('@/lib/email/resend', () => ({
  resend: { emails: { send: (...args: unknown[]) => sendMock(...args) } },
  emailConfig: { from: 'noreply@test.dev', to: 'owner@test.dev' },
}));

vi.mock('@/lib/email/templates/NewsletterTemplate', () => ({ default: () => null }));
vi.mock('@/lib/config/site-url', () => ({ getSiteUrl: () => 'https://example.com' }));
vi.mock('@/lib/monitoring/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { sendNewsletterBroadcast, sendTestNewsletter } from '@/app/actions/admin-newsletter';

function broadcastForm(subject = 'Novedades del portfolio', content = 'Contenido válido del envío.') {
  const fd = new FormData();
  fd.append('subject', subject);
  fd.append('content', content);
  return fd;
}

describe('admin newsletter broadcast actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockResolvedValue({ user: { isAdmin: true, email: 'admin@example.com' } });
    sendMock.mockResolvedValue({ data: { id: 'msg-1' }, error: null });
  });

  it('rejects non-admin callers', async () => {
    authMock.mockResolvedValue({ user: { isAdmin: false, email: 'user@example.com' } });

    const res = await sendNewsletterBroadcast(broadcastForm());
    expect(res.success).toBe(false);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('filters allowMarketing: true, paginates by cursor across >100 subs, and passes idempotencyKey + HMAC unsub token', async () => {
    const firstPage = Array.from({ length: 100 }, (_, i) => ({
      id: `sub-${String(i).padStart(3, '0')}`,
      email: `user${i}@example.com`,
      unsubToken: `secret-${i}`,
    }));
    const secondPage = [
      { id: 'sub-100', email: 'user100@example.com', unsubToken: 'secret-100' },
    ];

    findMany.mockResolvedValueOnce(firstPage).mockResolvedValueOnce(secondPage);

    const fd = broadcastForm();
    fd.append('campaignId', 'jan-2027');
    const res = await sendNewsletterBroadcast(fd);

    expect(res.success).toBe(true);
    expect(res.count).toBe(101);
    expect(res.failedCount).toBe(0);

    expect(findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { status: 'ACTIVE', allowMarketing: true },
        take: 100,
      })
    );
    expect(findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { status: 'ACTIVE', allowMarketing: true, id: { gt: 'sub-099' } },
        take: 100,
      })
    );

    expect(sendMock).toHaveBeenCalledTimes(101);
    const [payload, reqOptions] = sendMock.mock.calls[0] as [
      { to: string },
      { idempotencyKey: string; signal: AbortSignal },
    ];
    expect(payload.to).toBe('user0@example.com');
    expect(reqOptions.idempotencyKey).toMatch(/^broadcast-[a-f0-9]{16}-sub-000$/);
    expect(reqOptions.signal).toBeInstanceOf(AbortSignal);
  });

  it('reports partial failures with failedEmails and success: false', async () => {
    findMany.mockResolvedValueOnce([
      { id: 's1', email: 'ok@example.com', unsubToken: 'u1' },
      { id: 's2', email: 'fail@example.com', unsubToken: 'u2' },
    ]);
    sendMock
      .mockResolvedValueOnce({ data: { id: '1' }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'rate limit' } });

    const res = await sendNewsletterBroadcast(broadcastForm());

    expect(res.success).toBe(false);
    expect(res.partial).toBe(true);
    expect(res.count).toBe(1);
    expect(res.total).toBe(2);
    expect(res.failedCount).toBe(1);
    expect(res.failedEmails).toEqual(['fail@example.com']);
  });

  it('reports total failure when 0 emails succeed', async () => {
    findMany.mockResolvedValueOnce([{ id: 's1', email: 'fail@example.com', unsubToken: 'u1' }]);
    sendMock.mockRejectedValueOnce(new Error('network error'));

    const res = await sendNewsletterBroadcast(broadcastForm());

    expect(res.success).toBe(false);
    expect(res.partial).toBeUndefined();
    expect(res.count).toBe(0);
    expect(res.failedEmails).toEqual(['fail@example.com']);
  });

  it('sends test email to current admin', async () => {
    const res = await sendTestNewsletter(broadcastForm());
    expect(res.success).toBe(true);
    expect(sendMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'admin@example.com', subject: '[TEST] Novedades del portfolio' }),
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });
});
