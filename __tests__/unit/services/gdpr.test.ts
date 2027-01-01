import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const subscriberFindUnique = vi.fn();
const subscriberFindMany = vi.fn();
const subscriberDelete = vi.fn();
const subscriberDeleteMany = vi.fn();
const consentLogFindMany = vi.fn();
const consentLogDeleteMany = vi.fn();
const transaction = vi.fn();

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    subscriber: {
      findUnique: (...args: unknown[]) => subscriberFindUnique(...args),
      findMany: (...args: unknown[]) => subscriberFindMany(...args),
      delete: (...args: unknown[]) => subscriberDelete(...args),
      deleteMany: (...args: unknown[]) => subscriberDeleteMany(...args),
    },
    consentLog: {
      findMany: (...args: unknown[]) => consentLogFindMany(...args),
      deleteMany: (...args: unknown[]) => consentLogDeleteMany(...args),
    },
    $transaction: (...args: unknown[]) => transaction(...args),
  },
}));

vi.mock('@/lib/monitoring/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock('@/lib/monitoring/performance', () => ({
  trackDatabaseQuery: (_name: string, fn: () => unknown) => fn(),
}));

import {
  deleteUserData,
  exportUserData,
  purgeExpiredUnsubscribedSubscribers,
} from '@/lib/services/gdpr';

describe('GDPR service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg === 'function') {
        return arg({
          subscriber: {
            findMany: (...args: unknown[]) => subscriberFindMany(...args),
            deleteMany: (...args: unknown[]) => subscriberDeleteMany(...args),
          },
          consentLog: {
            deleteMany: (...args: unknown[]) => consentLogDeleteMany(...args),
          },
        });
      }
      return Promise.all(arg as Promise<unknown>[]);
    });
    consentLogDeleteMany.mockResolvedValue({ count: 1 });
    subscriberDelete.mockResolvedValue({});
    subscriberDeleteMany.mockResolvedValue({ count: 0 });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('exportUserData queries subscriber and consentLog in parallel with explicit select', async () => {
    const subDate = new Date('2026-01-01T00:00:00.000Z');
    subscriberFindUnique.mockResolvedValue({
      email: 'user@example.com',
      subscribedAt: subDate,
      confirmedAt: subDate,
      status: 'ACTIVE',
      consentGiven: true,
      consentDate: subDate,
      consentVersion: '1.0',
      allowAnalytics: false,
      allowMarketing: true,
      ipAddress: '203.0.113.5',
      userAgent: 'Mozilla/5.0',
    });
    consentLogFindMany.mockResolvedValue([
      { consentType: 'NEWSLETTER', consentGiven: true, consentDate: subDate, version: '1.0' },
    ]);

    const result = await exportUserData('user@example.com');

    expect(subscriberFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: 'user@example.com' },
        select: expect.objectContaining({ email: true, status: true, consentGiven: true }),
      })
    );
    expect(consentLogFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: 'user@example.com' },
        select: expect.objectContaining({ consentType: true, consentGiven: true }),
      })
    );
    expect(result?.consent_history).toHaveLength(1);
    expect(result?.privacy_settings.consent_given).toBe(true);
  });

  it('exportUserData returns null when subscriber does not exist', async () => {
    subscriberFindUnique.mockResolvedValue(null);
    consentLogFindMany.mockResolvedValue([]);

    await expect(exportUserData('ghost@example.com')).resolves.toBeNull();
  });

  it('deleteUserData returns discriminated status not_found, deleted, or error', async () => {
    subscriberDeleteMany.mockResolvedValueOnce({ count: 0 });
    const notFound = await deleteUserData('ghost@example.com');
    expect(notFound).toMatchObject({ success: false, status: 'not_found' });
    expect(consentLogDeleteMany).not.toHaveBeenCalled();

    subscriberDeleteMany.mockResolvedValueOnce({ count: 1 });
    const deleted = await deleteUserData('user@example.com');
    expect(deleted).toMatchObject({ success: true, status: 'deleted' });
    expect(transaction).toHaveBeenCalledTimes(2);

    transaction.mockRejectedValueOnce(new Error('pg timeout'));
    const failed = await deleteUserData('err@example.com');
    expect(failed).toMatchObject({ success: false, status: 'error' });
  });

  it('purgeExpiredUnsubscribedSubscribers deletes expired UNSUBSCRIBED/PENDING records past 30 days in batches', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-01T00:00:00.000Z'));

    subscriberFindMany
      .mockResolvedValueOnce([
        { id: 'sub-old-1', email: 'old1@example.com' },
        { id: 'sub-old-2', email: 'old2@example.com' },
      ])
      .mockResolvedValueOnce([]);
    subscriberDeleteMany.mockResolvedValueOnce({ count: 2 });

    const res = await purgeExpiredUnsubscribedSubscribers(30);

    const expectedCutoff = new Date('2026-06-01T00:00:00.000Z');
    expect(subscriberFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { status: 'UNSUBSCRIBED', unsubscribedAt: { lt: expectedCutoff } },
            { status: 'PENDING', confirmTokenExp: { lt: expectedCutoff } },
          ],
        },
        take: 100,
      })
    );
    expect(consentLogDeleteMany).toHaveBeenCalledWith({
      where: { email: { in: ['old1@example.com', 'old2@example.com'] } },
    });
    expect(subscriberDeleteMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([expect.objectContaining({ id: { in: ['sub-old-1', 'sub-old-2'] } })]),
        }),
      })
    );
    expect(res.purgedCount).toBe(2);
  });
});
