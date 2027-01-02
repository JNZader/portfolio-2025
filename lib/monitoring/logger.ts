import * as Sentry from '@sentry/nextjs';
import { redactSensitiveData, redactString } from './redact';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogContext {
  userId?: string;
  email?: string;
  path?: string;
  requestId?: string;
  service?: string;
  action?: string;
  duration?: number;
  [key: string]: unknown;
}

/**
 * Normalize unknown/plain-object provider errors (e.g. Resend SDK error objects)
 * into real Error instances so Sentry captures clean stacks and messages.
 */
export function toError(error: unknown, fallbackMessage = 'Unknown error'): Error {
  if (error instanceof Error) return error;
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof (error as { message: unknown }).message === 'string'
  ) {
    const wrapped = new Error((error as { message: string }).message);
    if ('name' in error && typeof (error as { name: unknown }).name === 'string') {
      wrapped.name = (error as { name: string }).name;
    }
    return wrapped;
  }
  return new Error(typeof error === 'string' ? error : fallbackMessage);
}

class Logger {
  private log(
    level: LogLevel,
    message: string,
    context?: LogContext,
    skipSentryMessage = false
  ): string | undefined {
    const timestamp = new Date().toISOString();
    const safeMessage = redactString(message);
    const environment =
      process.env.VERCEL_ENV ?? process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV;
    const release =
      process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;

    const enrichedContext = redactSensitiveData<LogContext>({
      ...context,
      timestamp,
      environment,
      ...(release && { release }),
    });

    // Console log: dev logs everything; production emits redacted structured JSON for info/warn/error
    if (process.env.NODE_ENV === 'development') {
      const prefix = context?.requestId ? `[${context.requestId.slice(0, 8)}]` : '';
      console[level](
        `[${timestamp}] ${prefix} ${level.toUpperCase()}: ${safeMessage}`,
        enrichedContext
      );
    } else if (process.env.NODE_ENV === 'production' && level !== 'debug') {
      console[level](
        JSON.stringify({
          level,
          message: safeMessage,
          ...enrichedContext,
        })
      );
    }

    // Send error messages to Sentry only when captureException has not already fired.
    // Warnings emit breadcrumbs rather than full Sentry issues to avoid quota/alert spam.
    if (level === 'error' && !skipSentryMessage) {
      return Sentry.captureMessage(safeMessage, {
        level: 'error',
        extra: enrichedContext,
      });
    }
    if (level === 'warn') {
      Sentry.addBreadcrumb({
        category: context?.service ?? 'app',
        level: 'warning',
        message: safeMessage,
        data: enrichedContext,
      });
    }
    return undefined;
  }

  debug(message: string, context?: LogContext) {
    this.log('debug', message, context);
  }

  info(message: string, context?: LogContext) {
    this.log('info', message, context);
  }

  warn(message: string, context?: LogContext) {
    this.log('warn', message, context);
  }

  error(message: string, error?: unknown, context?: LogContext): string | undefined {
    const normalized = error === undefined ? undefined : toError(error, message);
    let eventId: string | undefined;
    if (normalized) {
      eventId = Sentry.captureException(normalized, {
        extra: redactSensitiveData(context),
      });
    }

    const msgEventId = this.log(
      'error',
      message,
      {
        ...context,
        ...(normalized && { error: normalized.message, stack: normalized.stack }),
      },
      Boolean(normalized)
    );
    return eventId ?? msgEventId;
  }

  /**
   * Log performance metrics
   * @param name - Name of the operation being measured
   * @param duration - Duration in milliseconds
   * @param context - Additional context
   */
  performance(name: string, duration: number, context?: Omit<LogContext, 'duration'>) {
    this.info(`⚡ Performance: ${name}`, {
      ...context,
      duration,
      metric: 'performance',
      name,
    });
  }

  /**
   * Measure async operation performance
   * @param name - Name of the operation
   * @param fn - Async function to measure
   * @param context - Additional context
   */
  async measure<T>(name: string, fn: () => Promise<T>, context?: LogContext): Promise<T> {
    const start = performance.now();
    try {
      const result = await fn();
      const duration = performance.now() - start;
      this.performance(name, duration, { ...context, success: true });
      return result;
    } catch (error) {
      const duration = performance.now() - start;
      this.performance(name, duration, { ...context, success: false });
      throw error;
    }
  }
}

export const logger = new Logger();
