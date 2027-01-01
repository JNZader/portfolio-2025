import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { logger } from '@/lib/monitoring/logger';

const HEX_SHA256_RE = /^[a-f0-9]{64}$/i;

/**
 * Compute a SHA-256 hex digest for storing high-entropy single-use tokens at rest.
 */
export function hashToken(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

function getUnsubscribeSecret(): string {
  const configured =
    process.env.UNSUBSCRIBE_SECRET || process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (configured) {
    return configured;
  }

  if (process.env.NODE_ENV === 'production') {
    logger.error('UNSUBSCRIBE_SECRET/AUTH_SECRET not configured in production');
    throw new Error('Missing unsubscribe HMAC secret in production');
  }

  return 'dev-unsubscribe-secret';
}

function signUnsubscribePayload(subscriberId: string, unsubSecret: string): string {
  return createHmac('sha256', getUnsubscribeSecret())
    .update(`${subscriberId}:${unsubSecret}`, 'utf8')
    .digest('hex');
}

/**
 * Build a stateless HMAC-signed unsubscribe token (`<subscriberId>.<hmac>`) so
 * raw `unsubToken` values stored in PostgreSQL never travel directly in email URLs.
 */
export function buildUnsubscribeToken(subscriberId: string, unsubSecret: string): string {
  const mac = signUnsubscribePayload(subscriberId, unsubSecret);
  return `${subscriberId}.${mac}`;
}

/**
 * Parse a signed unsubscribe token, returning null for legacy raw tokens.
 */
export function parseUnsubscribeToken(token: string): { subscriberId: string; mac: string } | null {
  const dotIndex = token.indexOf('.');
  if (dotIndex <= 0 || dotIndex === token.length - 1 || token.indexOf('.', dotIndex + 1) !== -1) {
    return null;
  }

  const subscriberId = token.slice(0, dotIndex);
  const mac = token.slice(dotIndex + 1);
  if (!HEX_SHA256_RE.test(mac)) {
    return null;
  }

  return { subscriberId, mac };
}

/**
 * Constant-time verification of a signed unsubscribe token against the subscriber's stored secret.
 */
export function verifyUnsubscribeToken(
  subscriberId: string,
  unsubSecret: string,
  mac: string
): boolean {
  const expectedHex = signUnsubscribePayload(subscriberId, unsubSecret);
  const expectedBuf = Buffer.from(expectedHex.toLowerCase(), 'utf8');
  const actualBuf = Buffer.from(mac.toLowerCase(), 'utf8');
  if (expectedBuf.byteLength !== actualBuf.byteLength) {
    return false;
  }
  return timingSafeEqual(expectedBuf, actualBuf);
}
