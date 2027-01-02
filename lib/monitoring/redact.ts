const SENSITIVE_KEYS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'email',
  'useremail',
  'ip',
  'ipaddress',
  'clientip',
  'identifier',
  'rawvalue',
  'password',
  'secret',
  'token',
  'apikey',
  'api_key',
  'privatekey',
  'x-api-key',
  'x-forwarded-for',
  'x-real-ip',
  'referer',
  'useragent',
  'user-agent',
]);

const SENSITIVE_CAMEL_SUFFIX = /(?:Token|Secret|Password|ApiKey|PrivateKey)$/;
const SENSITIVE_SNAKE =
  /(^|[_-])(authorization|cookie|email|ip|forwarded|password|secret|token|api[-_]?key|referer|user[-_]?agent)([_-]|$)/i;
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const PLAIN_TIME = /^\d{2}:\d{2}:\d{2}$/;
const IPV6_CANDIDATE = /(?:[0-9a-f]{0,4}:){2,7}[0-9a-f:.]{0,15}/gi;
const HEX_GROUP = /^[0-9a-f]{1,4}$/i;
const IPV4_SEGMENT = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const BEARER = /\bBearer\s+[a-z0-9._~+/=-]+/gi;
const TOKEN_QUERY = /([?&](?:token|code)=)[^&\s]+/gi;

function countValidHexGroups(part: string): number | null {
  if (part === '') return 0;
  const groups = part.split(':');
  for (let i = 0; i < groups.length; i += 1) {
    const group = groups[i];
    const isMappedIpv4 = i === groups.length - 1 && IPV4_SEGMENT.test(group);
    if (!isMappedIpv4 && !HEX_GROUP.test(group)) {
      return null;
    }
  }
  return groups.length;
}

function isValidIpv6(candidate: string): boolean {
  if (PLAIN_TIME.test(candidate)) return false;

  const doubleColonParts = candidate.split('::');
  if (doubleColonParts.length > 2) return false;

  if (doubleColonParts.length === 1) {
    const count = countValidHexGroups(candidate);
    return count === 8;
  }

  const left = countValidHexGroups(doubleColonParts[0]);
  const right = countValidHexGroups(doubleColonParts[1]);
  if (left === null || right === null) return false;
  return left + right <= 7;
}

export function redactString(value: string): string {
  return value
    .replace(EMAIL, '[REDACTED_EMAIL]')
    .replace(IPV4, '[REDACTED_IP]')
    .replace(IPV6_CANDIDATE, (match) => (isValidIpv6(match) ? '[REDACTED_IP]' : match))
    .replace(BEARER, 'Bearer [REDACTED]')
    .replace(TOKEN_QUERY, '$1[REDACTED]');
}

export function redactSensitiveData<T>(value: T): T {
  const seen = new WeakSet<object>();

  const visit = (input: unknown, key?: string): unknown => {
    if (
      key &&
      (SENSITIVE_KEYS.has(key.toLowerCase()) ||
        SENSITIVE_CAMEL_SUFFIX.test(key) ||
        SENSITIVE_SNAKE.test(key))
    ) {
      return '[REDACTED]';
    }
    if (typeof input === 'string') return redactString(input);
    if (input === null || typeof input !== 'object') return input;
    if (seen.has(input)) return '[Circular]';
    seen.add(input);

    if (input instanceof Error) {
      return {
        name: input.name,
        message: redactString(input.message),
        stack: input.stack ? redactString(input.stack) : undefined,
      };
    }

    if (Array.isArray(input)) return input.map((item) => visit(item));

    return Object.fromEntries(
      Object.entries(input).map(([entryKey, entryValue]) => [entryKey, visit(entryValue, entryKey)])
    );
  };

  return visit(value) as T;
}
