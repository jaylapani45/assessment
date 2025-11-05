/**
 * Structured logging utility for consistent application logging
 */

export enum LogLevel {
  DEBUG = 'debug',
  INFO = 'info',
  WARN = 'warn',
  ERROR = 'error',
}

interface LogContext {
  [key: string]: unknown;
}

class Logger {
  private context: string;

  constructor(context: string) {
    this.context = context;
  }

  private formatMessage(level: LogLevel, message: string, meta?: LogContext): string {
    const timestamp = new Date().toISOString();
    const baseLog = {
      timestamp,
      level,
      context: this.context,
      message,
      ...meta,
    };
    return JSON.stringify(baseLog);
  }

  debug(message: string, meta?: LogContext): void {
    if (process.env.NODE_ENV === 'development') {
      console.debug(this.formatMessage(LogLevel.DEBUG, message, meta));
    }
  }

  info(message: string, meta?: LogContext): void {
    console.info(this.formatMessage(LogLevel.INFO, message, meta));
  }

  warn(message: string, meta?: LogContext): void {
    console.warn(this.formatMessage(LogLevel.WARN, message, meta));
  }

  error(message: string, error?: Error, meta?: LogContext): void {
    const errorMeta = error
      ? {
          error: {
            message: error.message,
            stack: error.stack,
            name: error.name,
          },
          ...meta,
        }
      : meta;
    console.error(this.formatMessage(LogLevel.ERROR, message, errorMeta));
  }
}

/**
 * Create a new logger instance with a specific context
 * @param context - The context/module name for this logger
 */
export function createLogger(context: string): Logger {
  return new Logger(context);
}
