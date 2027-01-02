import '@/lib/analytics/types';
import { logger } from '@/lib/monitoring/logger';
import { redactSensitiveData, redactString } from '@/lib/monitoring/redact';

/**
 * Track error - Emite un único evento a Sentry vía logger.error y envía resumen redactado a GA4/VA.
 * @returns eventId de Sentry para user feedback
 */
export function trackError(error: Error, context?: Record<string, unknown>): string | undefined {
  // Single Sentry capture + redacted JSON log
  const eventId = logger.error('Error tracked', error, {
    service: 'analytics',
    ...context,
  });

  const safeDescription = redactString(error.message);
  const safeContext = context ? redactSensitiveData(context) : undefined;

  // Google Analytics (métricas agregadas sin PII ni stack completo)
  if (typeof globalThis !== 'undefined' && globalThis.gtag) {
    globalThis.gtag('event', 'exception', {
      description: safeDescription,
      fatal: false,
      ...safeContext,
    });
  }

  // Vercel Analytics (evento resumido sin stack trace crudo)
  if (typeof globalThis !== 'undefined' && globalThis.va) {
    globalThis.va('track', 'error', {
      message: safeDescription,
      name: error.name,
      ...safeContext,
    });
  }

  return eventId;
}
