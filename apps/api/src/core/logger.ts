import { AsyncLocalStorage } from 'node:async_hooks';
import pino, { type DestinationStream, type Logger } from 'pino';

/**
 * Structured JSON logs for Cloud Logging (observability §2). The rule is "log only fields we
 * chose": bodies are never logged. Redaction is the safety net for mistakes (master plan §8).
 */
export type { Logger };

/** Per-request fields added to every line written while the request runs. */
export interface LogContext {
  requestId: string;
  traceId?: string | undefined;
  spanId?: string | undefined;
  userId?: string | undefined;
}

export const logContext = new AsyncLocalStorage<LogContext>();

const SEVERITY: Record<string, string> = {
  trace: 'DEBUG',
  debug: 'DEBUG',
  info: 'INFO',
  warn: 'WARNING',
  error: 'ERROR',
  fatal: 'CRITICAL',
};

/** Paths never written, at the top level and one level down. */
const SECRET_FIELDS = [
  'phone',
  'otp',
  'code',
  'token',
  'accessToken',
  'refreshToken',
  'expoPushToken',
  'pushToken',
  'authorization',
  'cookie',
  'email',
  'name',
  'ip',
  'clientIp',
  'password',
];
// Top-level `code` is the outcome code (e.g. "otp_locked") and is kept; nested `*.code` is not.
export const REDACT_PATHS = [
  ...SECRET_FIELDS.filter((f) => f !== 'code'),
  ...SECRET_FIELDS.map((f) => `*.${f}`),
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-goog-iap-jwt-assertion"]',
];

export interface LoggerOptions {
  level: string;
  service: string;
  env: string;
  version?: string | undefined;
  gcpProjectId?: string | undefined;
  destination?: DestinationStream;
}

export function createLogger(options: LoggerOptions): Logger {
  return pino(
    {
      level: options.level,
      messageKey: 'message',
      base: { service: options.service, env: options.env, version: options.version },
      timestamp: () => `,"time":"${new Date().toISOString()}"`,
      formatters: {
        level: (label) => ({ severity: SEVERITY[label] ?? 'DEFAULT' }),
      },
      redact: { paths: REDACT_PATHS, censor: '[redacted]' },
      mixin() {
        const ctx = logContext.getStore();
        if (!ctx) return {};
        const out: Record<string, string> = { request_id: ctx.requestId };
        if (ctx.traceId && options.gcpProjectId) {
          out['logging.googleapis.com/trace'] =
            `projects/${options.gcpProjectId}/traces/${ctx.traceId}`;
        }
        if (ctx.spanId) out['logging.googleapis.com/spanId'] = ctx.spanId;
        if (ctx.userId) out.user_id = ctx.userId;
        return out;
      },
    },
    options.destination,
  );
}

/** Error fields safe to log: type, code and stack. Never the message of a third-party error body. */
export function errorFields(err: unknown): Record<string, unknown> {
  if (err instanceof Error) {
    return { err_type: err.name, err_code: (err as { code?: unknown }).code, stack: err.stack };
  }
  return { err_type: typeof err };
}
