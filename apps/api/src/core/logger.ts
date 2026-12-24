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
  // User-written text, statement lines and what they say about money (observability §2.3).
  'fileName',
  'description',
  'narration',
  'note',
  'goalName',
  'billName',
  'salary',
];
// Top-level `code` is the outcome code (e.g. "otp_locked") and is kept; nested `*.code` is not.
export const REDACT_PATHS = [
  ...SECRET_FIELDS.filter((f) => f !== 'code'),
  ...SECRET_FIELDS.map((f) => `*.${f}`),
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-goog-iap-jwt-assertion"]',
];

/** Every money field, at any depth: `amountPaise`, `salaryPaise` and whatever is added next. */
function hideMoney(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(hideMoney);
  if (value === null || typeof value !== 'object') return value;
  if (Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, v]) => [
      key,
      /paise$/i.test(key) ? '[redacted]' : hideMoney(v),
    ]),
  );
}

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
        log: (fields) => hideMoney(fields) as Record<string, unknown>,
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

/**
 * Error fields safe to log: types, codes (a cause's SQLSTATE) and stack frames. Never a message:
 * Drizzle puts the SQL and every bound value (phone numbers, names, emails, IPs) in its message,
 * and Postgres echoes input values in its own. The stack starts with the message, so only the
 * frames after its own header are kept; a stack whose header doesn't match is dropped.
 */
export function errorFields(err: unknown): Record<string, unknown> {
  if (!(err instanceof Error)) return { err_type: typeof err };
  const cause = err.cause instanceof Error ? err.cause : undefined;
  return {
    err_type: err.name,
    err_code: codeOf(err),
    ...(cause ? { err_cause_type: cause.name, err_cause_code: codeOf(cause) } : {}),
    stack: stackFrames(err),
  };
}

function codeOf(err: Error): string | undefined {
  const code = (err as { code?: unknown }).code;
  return typeof code === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(code) ? code : undefined;
}

function stackFrames(err: Error): string | undefined {
  const header = err.message ? `${err.name}: ${err.message}` : err.name;
  if (!err.stack?.startsWith(`${header}\n`)) return undefined;
  const frames = err.stack
    .slice(header.length + 1)
    .split('\n')
    .filter((line) => /^\s+at /.test(line));
  return frames.length > 0 ? frames.join('\n') : undefined;
}
