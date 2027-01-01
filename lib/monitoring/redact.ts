const SENSITIVE_KEY =
  /^(?:authorization|cookie|email|userEmail|ip|ipAddress|clientIP|identifier|rawValue|password|secret|token|apiKey|privateKey)$/i;
const SENSITIVE_CAMEL_SUFFIX = /(?:Token|Secret|Password|ApiKey|PrivateKey)$/;
const SENSITIVE_SNAKE = /(^|_)(authorization|cookie|email|ip|password|secret|token)(_|$)/i;
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const IPV6 = /\b(?:[0-9a-f]{1,4}:){2,7}[0-9a-f]{0,4}\b/gi;
const BEARER = /\bBearer\s+[a-z0-9._~+/=-]+/gi;
const TOKEN_QUERY = /([?&](?:token|code)=)[^&\s]+/gi;

export function redactString(value: string): string {
  return value
    .replace(EMAIL, '[REDACTED_EMAIL]')
    .replace(IPV4, '[REDACTED_IP]')
    .replace(IPV6, '[REDACTED_IP]')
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
