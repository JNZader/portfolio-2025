import { prisma } from '@/lib/db/prisma';
import { logger } from '@/lib/monitoring/logger';
import { trackDatabaseQuery } from '@/lib/monitoring/performance';

export type DeleteUserDataResult =
  | { success: true; status: 'deleted'; message: string }
  | { success: false; status: 'not_found' | 'error'; message: string };

/**
 * Exportar todos los datos de un usuario
 */
export async function exportUserData(email: string) {
  logger.info('GDPR data export requested', {
    email,
  });

  const [subscriber, consentLogs] = await Promise.all([
    trackDatabaseQuery('subscriber.findUnique', () =>
      prisma.subscriber.findUnique({
        where: { email },
        select: {
          email: true,
          subscribedAt: true,
          confirmedAt: true,
          status: true,
          consentGiven: true,
          consentDate: true,
          consentVersion: true,
          allowAnalytics: true,
          allowMarketing: true,
          ipAddress: true,
          userAgent: true,
        },
      })
    ),
    trackDatabaseQuery('consentLog.findMany', () =>
      prisma.consentLog.findMany({
        where: { email },
        select: {
          consentType: true,
          consentGiven: true,
          consentDate: true,
          version: true,
        },
        orderBy: { consentDate: 'desc' },
      })
    ),
  ]);

  if (!subscriber) {
    logger.warn('GDPR data export failed - user not found', {
      email,
    });
    return null;
  }

  // Estructura de datos exportable
  const exportData = {
    personal_information: {
      email: subscriber.email,
      subscribed_at: subscriber.subscribedAt,
      confirmed_at: subscriber.confirmedAt,
      status: subscriber.status,
    },
    privacy_settings: {
      consent_given: subscriber.consentGiven,
      consent_date: subscriber.consentDate,
      consent_version: subscriber.consentVersion,
      allow_analytics: subscriber.allowAnalytics,
      allow_marketing: subscriber.allowMarketing,
    },
    metadata: {
      ip_address: subscriber.ipAddress,
      user_agent: subscriber.userAgent,
    },
    consent_history: consentLogs.map((log) => ({
      type: log.consentType,
      given: log.consentGiven,
      date: log.consentDate,
      version: log.version,
    })),
    export_metadata: {
      export_date: new Date().toISOString(),
      data_retention_policy:
        'Active until unsubscribe, then purged 30 days after unsubscription (unconfirmed pending records purged 30 days after token expiry)',
      right_exercised: 'GDPR Article 15 - Right of Access',
    },
  };

  logger.info('GDPR data export completed successfully', {
    email,
    recordsIncluded: consentLogs.length,
  });

  return exportData;
}

/**
 * Eliminar todos los datos de un usuario
 */
export async function deleteUserData(email: string): Promise<DeleteUserDataResult> {
  logger.info('GDPR data deletion requested', {
    email,
  });

  try {
    const deleted = await trackDatabaseQuery('gdpr.deleteTransaction', () =>
      prisma.$transaction(async (tx) => {
        const result = await tx.subscriber.deleteMany({
          where: { email },
        });
        if (result.count === 0) {
          return false;
        }
        await tx.consentLog.deleteMany({
          where: { email },
        });
        return true;
      })
    );

    if (!deleted) {
      logger.warn('GDPR data deletion failed - user not found', {
        email,
      });
      return {
        success: false,
        status: 'not_found',
        message: 'No se encontraron datos para este email',
      };
    }

    logger.info('GDPR data deletion completed successfully', {
      email,
    });

    return {
      success: true,
      status: 'deleted',
      message: 'Todos los datos han sido eliminados permanentemente',
    };
  } catch (error) {
    logger.error('Failed to delete user data', error as Error, {
      email,
    });
    return {
      success: false,
      status: 'error',
      message: 'Error al eliminar los datos. Por favor, contacta a soporte.',
    };
  }
}

/**
 * Purga suscriptores dados de baja o pendientes expirados hace más de `retentionDays` días.
 */
export async function purgeExpiredUnsubscribedSubscribers(retentionDays = 30): Promise<{
  purgedCount: number;
  cutoffIso: string;
}> {
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const expiryPredicate = {
    OR: [
      { status: 'UNSUBSCRIBED' as const, unsubscribedAt: { lt: cutoff } },
      { status: 'PENDING' as const, confirmTokenExp: { lt: cutoff } },
    ],
  };
  let purgedCount = 0;

  while (true) {
    const batchResult = await trackDatabaseQuery('gdpr.purgeRetentionBatch', () =>
      prisma.$transaction(async (tx) => {
        const expired = await tx.subscriber.findMany({
          where: expiryPredicate,
          select: { id: true, email: true },
          take: 100,
          orderBy: { subscribedAt: 'asc' },
        });

        if (expired.length === 0) {
          return { candidateCount: 0, deletedCount: 0 };
        }

        const ids = expired.map((s) => s.id);
        const emails = expired.map((s) => s.email);

        // Re-apply the expiry predicate inside deleteMany so a concurrent resubscribe
        // is never erased mid-purge.
        const deleted = await tx.subscriber.deleteMany({
          where: {
            AND: [{ id: { in: ids } }, expiryPredicate],
          },
        });

        if (deleted.count > 0) {
          const remaining = await tx.subscriber.findMany({
            where: { email: { in: emails } },
            select: { email: true },
          });
          const remainingEmails = new Set(remaining.map((s) => s.email));
          const deletedEmails = emails.filter((e) => !remainingEmails.has(e));
          if (deletedEmails.length > 0) {
            await tx.consentLog.deleteMany({ where: { email: { in: deletedEmails } } });
          }
        }

        return { candidateCount: expired.length, deletedCount: deleted.count };
      })
    );

    if (batchResult.candidateCount === 0) {
      break;
    }

    purgedCount += batchResult.deletedCount;
    if (batchResult.candidateCount < 100) {
      break;
    }
  }

  logger.info('GDPR retention purge finished', { purgedCount, cutoffIso: cutoff.toISOString() });
  return { purgedCount, cutoffIso: cutoff.toISOString() };
}
