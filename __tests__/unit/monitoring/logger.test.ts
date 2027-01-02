import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { captureException, captureMessage, addBreadcrumb } = vi.hoisted(() => ({
  captureException: vi.fn().mockReturnValue('evt-exception-1'),
  captureMessage: vi.fn().mockReturnValue('evt-message-1'),
  addBreadcrumb: vi.fn(),
}));

vi.mock('@sentry/nextjs', () => ({
  captureException,
  captureMessage,
  addBreadcrumb,
}));

import { trackError } from '@/lib/analytics/errors';
import { logger, toError } from '@/lib/monitoring/logger';

describe('logger & trackError telemetry', () => {
  beforeEach(() => {
    captureException.mockClear();
    captureMessage.mockClear();
    addBreadcrumb.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('captures a single Sentry exception for logger.error with an error object', () => {
    const eventId = logger.error('Failure happened', new Error('boom'), { service: 'api' });

    expect(eventId).toBe('evt-exception-1');
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureMessage).not.toHaveBeenCalled();
  });

  it('records warnings as Sentry breadcrumbs rather than full issue events', () => {
    logger.warn('Rate limited client', { service: 'proxy', ip: '203.0.113.10' });

    expect(captureMessage).not.toHaveBeenCalled();
    expect(addBreadcrumb).toHaveBeenCalledTimes(1);
    expect(addBreadcrumb).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 'warning',
        data: expect.objectContaining({ ip: '[REDACTED]' }),
      })
    );
  });

  it('reuses Sentry eventId in trackError and redacts PII before calling gtag/va', () => {
    const gtag = vi.fn();
    const va = vi.fn();
    vi.stubGlobal('gtag', gtag);
    vi.stubGlobal('va', va);

    const err = new Error('Crash for alice@example.com from 203.0.113.9');
    const eventId = trackError(err, { email: 'alice@example.com', path: '/contacto' });

    expect(eventId).toBe('evt-exception-1');
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureMessage).not.toHaveBeenCalled();
    expect(gtag).toHaveBeenCalledWith(
      'event',
      'exception',
      expect.objectContaining({
        description: 'Crash for [REDACTED_EMAIL] from [REDACTED_IP]',
        email: '[REDACTED]',
      })
    );
    const vaPayload = va.mock.calls[0]?.[2] as Record<string, unknown>;
    expect(vaPayload.stack).toBeUndefined();
    expect(vaPayload.message).toBe('Crash for [REDACTED_EMAIL] from [REDACTED_IP]');
    expect(vaPayload.email).toBe('[REDACTED]');
  });

  it('wraps Resend plain error objects in real Error instances via toError', () => {
    const wrapped = toError({ name: 'validation_error', message: 'Domain not verified' });
    expect(wrapped).toBeInstanceOf(Error);
    expect(wrapped.name).toBe('validation_error');
    expect(wrapped.message).toBe('Domain not verified');
  });
});
