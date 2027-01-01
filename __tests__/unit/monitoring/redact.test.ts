import { describe, expect, it } from 'vitest';
import { redactSensitiveData, redactString } from '@/lib/monitoring/redact';

describe('redactSensitiveData', () => {
  it('redacts direct and nested PII and credentials', () => {
    const result = redactSensitiveData({
      email: 'person@example.com',
      ip: '203.0.113.42',
      nested: {
        token: 'secret-token',
        cookie: 'session=abc',
        authorization: 'Bearer abc.def',
      },
    });

    expect(result).toEqual({
      email: '[REDACTED]',
      ip: '[REDACTED]',
      nested: {
        token: '[REDACTED]',
        cookie: '[REDACTED]',
        authorization: '[REDACTED]',
      },
    });
  });

  it('scrubs PII embedded in messages and URLs', () => {
    const result = redactSensitiveData({
      message:
        'user person@example.com from 203.0.113.42 opened /confirm?token=abc123&next=/home',
    });
    expect(result.message).not.toContain('person@example.com');
    expect(result.message).not.toContain('203.0.113.42');
    expect(result.message).not.toContain('abc123');
  });

  it('scrubs Error message and stack fields', () => {
    const result = redactSensitiveData(new Error('failed for person@example.com')) as unknown as {
      message: string;
      stack?: string;
    };
    expect(result.message).toBe('failed for [REDACTED_EMAIL]');
    expect(result.stack).not.toContain('person@example.com');
  });

  it('redacts camelCase PII keys, IPv6 addresses, and hyphenated bearer tokens', () => {
    const result = redactSensitiveData({
      ipAddress: '2001:0db8:85a3:0000:0000:8a2e:0370:7334',
      clientIP: '198.51.100.10',
      userEmail: 'alice@example.com',
      identifier: '198.51.100.10',
      rawValue: 'http://bad.local',
      note: 'auth Bearer tok-123_abc.xyz from 2001:0db8:85a3::7334',
    });

    expect(result.ipAddress).toBe('[REDACTED]');
    expect(result.clientIP).toBe('[REDACTED]');
    expect(result.userEmail).toBe('[REDACTED]');
    expect(result.identifier).toBe('[REDACTED]');
    expect(result.rawValue).toBe('[REDACTED]');
    expect(result.note).not.toContain('tok-123_abc.xyz');
    expect(result.note).not.toContain('2001:0db8');
  });

  it('redacts camelCase credential keys like confirmToken, unsubToken, apiKey', () => {
    const result = redactSensitiveData({
      confirmToken: 'raw-confirm',
      unsubToken: 'raw-unsub',
      sessionToken: 'raw-session',
      apiKey: 're_secret',
    });

    expect(result).toEqual({
      confirmToken: '[REDACTED]',
      unsubToken: '[REDACTED]',
      sessionToken: '[REDACTED]',
      apiKey: '[REDACTED]',
    });
  });

  it('redactString scrubs emails, IPs and query tokens from log messages', () => {
    const clean = redactString('Failed delivery to reader@example.com from 203.0.113.5?token=abc');
    expect(clean).not.toContain('reader@example.com');
    expect(clean).not.toContain('203.0.113.5');
    expect(clean).not.toContain('abc');
  });
});
