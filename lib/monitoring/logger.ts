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

class Logger {
  private log(level: LogLevel, message: string, context?: LogContext) {
    const timestamp = new Date().toISOString();
    const safeMessage = redactString(message);

    const enrichedContext = redactSensitiveData<LogContext>({
      ...context,
      timestamp,
      environment: process.env.NODE_ENV,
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

    // Send to Sentry
    if (level === 'error') {
      Sentry.captureMessage(safeMessage, {
        level: 'error',
        extra: enrichedContext,
      });
    } else if (level === 'warn') {
      Sentry.captureMessage(safeMessage, {
        level: 'warning',
        extra: enrichedContext,
      });
    }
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

  error(message: string, error?: Error, context?: LogContext) {
    if (error) {
      Sentry.captureException(error, {
        extra: redactSensitiveData(context),
      });
    }

    this.log('error', message, { ...context, error: error?.message, stack: error?.stack });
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
