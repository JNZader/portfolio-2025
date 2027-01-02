import * as Sentry from '@sentry/nextjs';
import { redactSensitiveData } from '@/lib/monitoring/redact';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  tracesSampler(samplingContext) {
    const name = String(samplingContext?.name ?? '');
    if (name.includes('/api/health')) return 0;
    return process.env.NODE_ENV === 'production' ? 0.2 : 1.0;
  },

  debug: false,

  environment:
    process.env.VERCEL_ENV ??
    process.env.NEXT_PUBLIC_VERCEL_ENV ??
    process.env.NODE_ENV ??
    'development',

  release: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,

  beforeSend(event) {
    if (process.env.NODE_ENV === 'development') {
      console.error('Sentry server event:', event);
      return null;
    }

    return redactSensitiveData(event);
  },
});
