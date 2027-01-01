import { beforeEach, describe, expect, it, vi } from 'vitest';

// Anti-enumeration regression tests: every subscriber state (new, active,
// pending, unsubscribed) must produce an indistinguishable response,
// otherwise an attacker can probe which emails are subscribed.

const findUnique = vi.fn();
const create = vi.fn().mockResolvedValue({});
const update = vi.fn().mockResolvedValue({});
const deleteMany = vi.fn().mockResolvedValue({ count: 0 });

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    subscriber: {
      findUnique: (...args: unknown[]) => findUnique(...args),
      create: (...args: unknown[]) => create(...args),
      update: (...args: unknown[]) => update(...args),
      deleteMany: (...args: unknown[]) => deleteMany(...args),
    },
  },
}));

const sendMock = vi.fn().mockResolvedValue({ data: { id: 'email-id' }, error: null });
vi.mock('@/lib/email/resend', () => ({
  resend: { emails: { send: (...args: unknown[]) => sendMock(...args) } },
  emailConfig: { from: 'noreply@test.dev', to: 'owner@test.dev' },
}));

vi.mock('@/lib/email/templates/NewsletterConfirm', () => ({ default: () => null }));

const limit = vi.fn().mockResolvedValue({ success: true });
vi.mock('@/lib/rate-limit/redis', () => ({
  newsletterRateLimiter: { limit: (...args: unknown[]) => limit(...args) },
  getClientIdentifier: vi.fn().mockReturnValue('127.0.0.1'),
}));
vi.mock('next/headers', () => ({
  headers: vi.fn().mockResolvedValue(new Headers({ 'user-agent': 'vitest' })),
}));

vi.mock('@/lib/monitoring/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock('@/lib/monitoring/performance', () => ({
  trackDatabaseQuery: (_name: string, fn: () => unknown) => fn(),
  trackEmailSend: (_name: string, fn: () => unknown) => fn(),
}));

// sendConfirmationEmail hace no-op sin RESEND_API_KEY (modo dev) — los tests
// necesitan la key seteada para ejercitar el envío real (mockeado).
process.env.RESEND_API_KEY = 'test-key';

import { subscribeToNewsletter } from '@/app/actions/newsletter';
import { getClientIdentifier } from '@/lib/rate-limit/redis';

const mockedGetClientIdentifier = vi.mocked(getClientIdentifier);

function formDataWith(email: string) {
  const fd = new FormData();
  fd.append('email', email);
  return fd;
}

async function subscribeAs(existing: { status: string } | null) {
  findUnique.mockResolvedValue(
    existing ? { email: 'x@example.com', ...existing } : null
  );
  return subscribeToNewsletter(formDataWith('x@example.com'));
}

describe('subscribeToNewsletter — anti-enumeration', () => {
  beforeEach(() => {
    findUnique.mockReset();
    create.mockClear();
    update.mockClear();
    sendMock.mockClear();
    limit.mockResolvedValue({ success: true });
    mockedGetClientIdentifier.mockReturnValue('127.0.0.1');
  });

  it('returns the SAME response for every subscriber state', async () => {
    const newSubscriber = await subscribeAs(null);
    const active = await subscribeAs({ status: 'ACTIVE' });
    const pending = await subscribeAs({ status: 'PENDING' });
    const unsubscribed = await subscribeAs({ status: 'UNSUBSCRIBED' });

    // All succeed with the identical generic message — no state leaks.
    expect(newSubscriber).toEqual(active);
    expect(active).toEqual(pending);
    expect(pending).toEqual(unsubscribed);
    expect(newSubscriber.success).toBe(true);
  });

  it('does not send any email for an already-active subscriber', async () => {
    await subscribeAs({ status: 'ACTIVE' });
    expect(sendMock).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('creates the subscriber and sends confirmation for a new email', async () => {
    await subscribeAs(null);
    expect(create).toHaveBeenCalledTimes(1);
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it('rejects when rate limited', async () => {
    limit.mockResolvedValue({ success: false });
    const result = await subscribeAs(null);
    expect(result.success).toBe(false);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('rejects an invalid email without touching the database', async () => {
    const result = await subscribeToNewsletter(formDataWith('not-an-email'));
    expect(result.success).toBe(false);
    expect(findUnique).not.toHaveBeenCalled();
  });
});

// Regression: getClientIdentifier falls back to the literal 'unknown' when no
// IP header resolves. That fallback is correct for rate-limit bucketing but
// must NOT be persisted as subscriber.ipAddress — the persistence boundary
// maps it to null.
describe('subscribeToNewsletter — ipAddress persistence', () => {
  beforeEach(() => {
    findUnique.mockReset();
    create.mockClear();
    update.mockClear();
    sendMock.mockClear();
    limit.mockResolvedValue({ success: true });
    mockedGetClientIdentifier.mockReturnValue('127.0.0.1');
  });

  it('persists ipAddress NULL on the create path when no IP header resolves', async () => {
    mockedGetClientIdentifier.mockReturnValue('unknown');

    await subscribeAs(null);

    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({ ipAddress: null }),
    });
  });

  it('persists the resolved IP on the create path when headers are present', async () => {
    mockedGetClientIdentifier.mockReturnValue('203.0.113.10');

    await subscribeAs(null);

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({ ipAddress: '203.0.113.10' }),
    });
  });

  it('persists ipAddress NULL on the resubscribe path when no IP header resolves', async () => {
    mockedGetClientIdentifier.mockReturnValue('unknown');

    await subscribeAs({ status: 'UNSUBSCRIBED' });

    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({
      where: { email: 'x@example.com' },
      data: expect.objectContaining({ ipAddress: null }),
    });
  });

  it('persists the resolved IP on the resubscribe path when headers are present', async () => {
    mockedGetClientIdentifier.mockReturnValue('203.0.113.10');

    await subscribeAs({ status: 'UNSUBSCRIBED' });

    expect(update).toHaveBeenCalledWith({
      where: { email: 'x@example.com' },
      data: expect.objectContaining({ ipAddress: '203.0.113.10' }),
    });
  });
});

describe('subscribeToNewsletter — state & failure integrity', () => {
  beforeEach(() => {
    findUnique.mockReset();
    create.mockClear();
    update.mockClear();
    deleteMany.mockClear();
    sendMock.mockClear();
    sendMock.mockResolvedValue({ data: { id: 'email-id' }, error: null });
    limit.mockResolvedValue({ success: true });
    mockedGetClientIdentifier.mockReturnValue('127.0.0.1');
  });

  it('stores SHA-256 hash of confirmToken at rest instead of raw token', async () => {
    await subscribeAs(null);

    const createCall = create.mock.calls[0][0] as { data: { confirmToken: string } };
    expect(createCall.data.confirmToken).toMatch(/^[a-f0-9]{64}$/);
  });

  it('removes orphan PENDING row when initial confirmation email throws', async () => {
    findUnique.mockResolvedValue(null);
    sendMock.mockRejectedValueOnce(new Error('network reset'));

    const result = await subscribeToNewsletter(formDataWith('x@example.com'));

    expect(result).toEqual({ success: false, errorKey: 'toastSendError' });
    expect(deleteMany).toHaveBeenCalledWith({ where: { email: 'x@example.com', status: 'PENDING' } });
  });

  it('reverts UNSUBSCRIBED transition even when confirmation email rejects', async () => {
    const unsubscribedAt = new Date('2026-01-01T00:00:00.000Z');
    findUnique.mockResolvedValue({ email: 'x@example.com', status: 'UNSUBSCRIBED', unsubscribedAt });
    sendMock.mockRejectedValueOnce(new Error('resend socket hangup'));

    const result = await subscribeToNewsletter(formDataWith('x@example.com'));

    expect(result).toEqual({ success: false, errorKey: 'toastSendError' });
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('returns generic success without calling create for BOUNCED or COMPLAINED', async () => {
    const bounced = await subscribeAs({ status: 'BOUNCED' });
    const complained = await subscribeAs({ status: 'COMPLAINED' });

    expect(bounced).toEqual({ success: true, messageKey: 'toastSubscribe' });
    expect(complained).toEqual({ success: true, messageKey: 'toastSubscribe' });
    expect(create).not.toHaveBeenCalled();
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('handles concurrent P2002 unique constraint race idempotently', async () => {
    findUnique.mockResolvedValue(null);
    create.mockRejectedValueOnce(Object.assign(new Error('Unique violation'), { code: 'P2002' }));

    const result = await subscribeToNewsletter(formDataWith('x@example.com'));

    expect(result).toEqual({ success: true, messageKey: 'toastSubscribe' });
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('reverts UNSUBSCRIBED transition when confirmation email fails', async () => {
    const unsubscribedAt = new Date('2026-01-01T00:00:00.000Z');
    findUnique.mockResolvedValue({ email: 'x@example.com', status: 'UNSUBSCRIBED', unsubscribedAt });
    sendMock.mockResolvedValueOnce({ data: null, error: { message: 'resend down' } });

    const result = await subscribeToNewsletter(formDataWith('x@example.com'));

    expect(result).toEqual({ success: false, errorKey: 'toastSendError' });
    expect(update).toHaveBeenCalledTimes(2);
    expect(update.mock.calls[1][0]).toEqual({
      where: { email: 'x@example.com' },
      data: {
        status: 'UNSUBSCRIBED',
        unsubscribedAt,
        confirmToken: null,
        confirmTokenExp: null,
      },
    });
  });

  it('fails closed in production when RESEND_API_KEY is missing', async () => {
    const prevKey = process.env.RESEND_API_KEY;
    const prevEnv = process.env.NODE_ENV;
    delete process.env.RESEND_API_KEY;
    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';

    try {
      const result = await subscribeAs({ status: 'PENDING' });
      expect(result).toEqual({ success: false, errorKey: 'toastSendError' });
    } finally {
      process.env.RESEND_API_KEY = prevKey;
      (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
    }
  });
});
