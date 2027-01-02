const SENSITIVE_KEY =
  /^(?:authorization|cookie|set-cookie|email|userEmail|ip|ipAddress|clientIP|identifier|rawValue|password|secret|token|apiKey|api_key|privateKey|x-api-key|x-forwarded-for|x-real-ip|referer|userAgent|user-agent)$/i;
const SENSITIVE_CAMEL_SUFFIX = /(?:Token|Secret|Password|ApiKey|PrivateKey)$/;
const SENSITIVE_SNAKE =
  /(^|[_-])(authorization|cookie|email|ip|forwarded|password|secret|token|api[-_]?key|referer|user[-_]?agent)([_-]|$)/i;
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
// Match compressed (`::`) or multi-segment hex IPv6 addresses while leaving
// plain decimal `HH:MM:SS` wall-clock timestamps untouched.
const IPV6_TOKEN =
  /(?<![0-9A-Za-z:])(?:(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}|(?:[0-9a-f]{1,4}:){1,7}:|(?:[0-9a-f]{1,4}:){1,6}:[0-9a-f]{1,4}|(?:[0-9a-f]{1,4}:){1,5}(?::[0-9a-f]{1,4}){1,2}|(?:[0-9a-f]{1,4}:){1,4}(?::[0-9a-f]{1,4}){1,3}|(?:[0-9a-f]{1,4}:){1,3}(?::[0-9a-f]{1,4}){1,4}|(?:[0-9a-f]{1,4}:){1,2}(?::[0-9a-f]{1,4}){1,5}|[0-9a-f]{1,4}:(?::[0-9a-f]{1,4}){1,6}|:(?::[0-9a-f]{1,4}){1,7}|::(?:ffff(?::0{1,4})?:)?(?:\d{1,3}\.){3}\d{1,3}|::1?)(?![0-9A-Za-z:])/gi;
const PLAIN_TIME = /^\d{2}:\d{2}:\d{2}$/;
const BEARER = /\bBearer\s+[a-z0-9._~+/=-]+/gi;
const TOKEN_QUERY = /([?&](?:token|code)=)[^&\s]+/gi;

export function redactString(value: string): string {
  return value
    .replace(EMAIL, '[REDACTED_EMAIL]')
    .replace(IPV4, '[REDACTED_IP]')
    .replace(IPV6_TOKEN, (match) => (PLAIN_TIME.test(match) ? match : '[REDACTED_IP]'))
    .replace(BEARER, 'Bearer [REDACTED]')
    .replace(TOKEN_QUERY, '$1[REDACTED]');
}

export function redactSensitiveData<T>(value: T): T {
  const seen = new WeakSet<object>();

  const visit = (input: unknown, key?: string): unknown => {
    if (
      key &&
      (SENSITIVE_KEY.test(key) || SENSITIVE_CAMEL_SUFFIX.test(key) || SENSITIVE_SNAKE.test(key))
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
