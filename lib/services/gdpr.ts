import { prisma } from '@/lib/db/prisma';
import type { ConsentType } from '@/lib/generated/prisma/client';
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
      data_retention_policy: '24 months from last activity',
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

  const subscriber = await trackDatabaseQuery('subscriber.findUnique', () =>
    prisma.subscriber.findUnique({
      where: { email },
      select: { id: true },
    })
  );

  if (!subscriber) {
    logger.warn('GDPR data deletion failed - user not found', {
      email,
    });
    return {
      success: false,
      status: 'not_found',
      message: 'No se encontraron datos para este email',
    };
  }

  try {
    await trackDatabaseQuery('gdpr.deleteTransaction', () =>
      prisma.$transaction([
        prisma.consentLog.deleteMany({
          where: { email },
        }),
        prisma.subscriber.delete({
          where: { email },
        }),
      ])
    );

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
 * Purga suscriptores dados de baja hace más de `retentionDays` días (política 30 días).
 */
export async function purgeExpiredUnsubscribedSubscribers(retentionDays = 30): Promise<{
  purgedCount: number;
  cutoffIso: string;
}> {
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  let purgedCount = 0;

  while (true) {
    const batch = await trackDatabaseQuery('subscriber.findManyExpired', () =>
      prisma.subscriber.findMany({
        where: {
          status: 'UNSUBSCRIBED',
          unsubscribedAt: { lt: cutoff },
        },
        select: { id: true, email: true },
        take: 100,
        orderBy: { unsubscribedAt: 'asc' },
      })
    );

    if (batch.length === 0) {
      break;
    }

    const ids = batch.map((s) => s.id);
    const emails = batch.map((s) => s.email);

    await trackDatabaseQuery('gdpr.purgeRetentionBatch', () =>
      prisma.$transaction([
        prisma.consentLog.deleteMany({ where: { email: { in: emails } } }),
        prisma.subscriber.deleteMany({ where: { id: { in: ids } } }),
      ])
    );

    purgedCount += batch.length;
    if (batch.length < 100) {
      break;
    }
  }

  logger.info('GDPR retention purge finished', { purgedCount, cutoffIso: cutoff.toISOString() });
  return { purgedCount, cutoffIso: cutoff.toISOString() };
}

/**
 * Registrar consentimiento
 */
export async function logConsent(data: {
  email: string;
  consentType: ConsentType;
  consentGiven: boolean;
  ipAddress?: string;
  userAgent?: string;
  version?: string;
}) {
  logger.info('Consent logged', {
    email: data.email,
    consentType: data.consentType,
    consentGiven: data.consentGiven,
    version: data.version ?? '1.0',
  });

  await trackDatabaseQuery('consentLog.create', () =>
    prisma.consentLog.create({
      data: {
        email: data.email,
        consentType: data.consentType,
        consentGiven: data.consentGiven,
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
        version: data.version ?? '1.0',
      },
    })
  );
}

/**
 * Actualizar preferencias de privacidad
 */
export async function updatePrivacySettings(
  email: string,
  settings: {
    allowAnalytics?: boolean;
    allowMarketing?: boolean;
  }
) {
  logger.info('Privacy settings updated', {
    email,
    allowAnalytics: settings.allowAnalytics,
    allowMarketing: settings.allowMarketing,
  });

  await trackDatabaseQuery('subscriber.update', () =>
    prisma.subscriber.update({
      where: { email },
      data: {
        allowAnalytics: settings.allowAnalytics,
        allowMarketing: settings.allowMarketing,
      },
    })
  );
}
