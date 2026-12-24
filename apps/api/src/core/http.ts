import { OpenAPIHono } from '@hono/zod-openapi';
import type { ErrorResponse } from '@paisaroll/contracts';
import type { z } from '@hono/zod-openapi';
import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import type { Context, MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { isConnectionLost } from './db';
import { AppError, errors } from './errors';
import { errorFields, logContext, type LogContext, type Logger } from './logger';

type ErrorBody = z.infer<typeof ErrorResponse>;

/** Who is calling, set by the auth middleware on bearer routes. */
export interface AuthContext {
  userId: string;
  sessionId: string;
  familyId: string;
  /** `devices.id` (row id). */
  deviceRowId: string;
  /** `devices.install_id`: the app's deviceId. */
  installId: string;
}

export interface HonoEnv {
  Variables: {
    requestId: string;
    clientIp: string | null;
    auth: AuthContext | undefined;
    log: LogContext;
    /** The `code` of the error answered, for the request log line (T3). */
    errorCode: string | undefined;
  };
}

/** The 400 a request-validation failure gets, in the contracts' ErrorResponse shape. */
export function invalidRequestResponse(c: Context<HonoEnv>) {
  const err = errors.invalidRequest();
  c.set('errorCode', err.code);
  return c.json(errorBody(err, c.get('requestId')), 400);
}

/** An OpenAPIHono app whose request-validation failures use the contracts' ErrorResponse shape. */
export function createRouter() {
  return new OpenAPIHono<HonoEnv>({
    defaultHook: (result, c) => {
      if (!result.success) return invalidRequestResponse(c);
    },
  });
}

export function notFound(requestId?: string): ErrorBody {
  return errorBody(errors.notFound(), requestId);
}

function errorBody(err: AppError, requestId: string | undefined): ErrorBody {
  return {
    error: {
      code: err.code,
      message: err.message,
      ...(requestId ? { requestId } : {}),
      ...err.extras,
    },
  };
}

const REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;
const TRACEPARENT = /^[0-9a-f]{2}-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/;
const CLOUD_TRACE = /^([0-9a-f]{32})(?:\/(\d+))?/;

/** Trace correlation from W3C `traceparent`, else Google's `X-Cloud-Trace-Context`. */
export function parseTrace(headers: {
  traceparent?: string | undefined;
  cloudTrace?: string | undefined;
}): { traceId?: string; spanId?: string } {
  const tp = headers.traceparent ? TRACEPARENT.exec(headers.traceparent) : null;
  if (tp) return { traceId: tp[1], spanId: tp[2] };
  const ct = headers.cloudTrace ? CLOUD_TRACE.exec(headers.cloudTrace) : null;
  if (ct) {
    const span = ct[2] ? BigInt(ct[2]).toString(16).padStart(16, '0') : undefined;
    return { traceId: ct[1], ...(span ? { spanId: span } : {}) };
  }
  return {};
}

/**
 * The client IP behind Google's load balancer: it appends "<client>, <lb>" to X-Forwarded-For,
 * so the client is the second-to-last entry. Earlier entries are whatever the client sent.
 */
export function clientIpFrom(xff: string | undefined): string | null {
  if (!xff) return null;
  const hops = xff
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
  const candidate = hops.length >= 2 ? hops[hops.length - 2] : hops[0];
  return candidate && isIP(candidate) ? candidate : null;
}

/**
 * First middleware on every service: request id, trace context, client IP, one request log line.
 * The request id comes back in the `X-Request-Id` header and in every error body.
 */
export function requestContext(logger: Logger): MiddlewareHandler<HonoEnv> {
  return async (c, next) => {
    const given = c.req.header('x-request-id');
    const requestId = given && REQUEST_ID.test(given) ? given : randomUUID();
    const trace = parseTrace({
      traceparent: c.req.header('traceparent'),
      cloudTrace: c.req.header('x-cloud-trace-context'),
    });
    const log: LogContext = { requestId, ...trace };
    c.set('requestId', requestId);
    c.set('clientIp', clientIpFrom(c.req.header('x-forwarded-for')));
    c.set('log', log);
    const started = performance.now();
    await logContext.run(log, async () => {
      await next();
      c.header('X-Request-Id', requestId);
      // Answers carry personal data, so no HTTP cache may keep one, unless the route says it may.
      if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store');
      const status = c.res.status;
      const line = {
        method: c.req.method,
        route: c.req.routePath,
        status,
        // The stable code of an error answer only: never anything the request carried.
        ...(c.get('errorCode') ? { code: c.get('errorCode') } : {}),
        duration_ms: Math.round(performance.now() - started),
      };
      if (status >= 500) logger.error(line, 'request');
      else logger.info(line, 'request');
    });
  };
}

/**
 * security.md §8: an answer a browser can ask for (admin-api, and the web deletion routes) is data,
 * never a page. If a browser is ever made to open one, it loads nothing, can't be framed, and says
 * nothing about where it was.
 */
export const dataOnly: MiddlewareHandler = async (c, next) => {
  await next();
  c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'no-referrer');
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
};

/**
 * The most a JSON request may carry (security.md §8): offline-sync.md §6's 256 KB, for the largest
 * body the app sends. Statement uploads have their own, larger limit.
 */
export const MAX_JSON_BODY_BYTES = 256 * 1024;

/**
 * Refuses a bigger body before it is held in memory: at once when Content-Length says so, else as
 * soon as the pieces add up to more. Routes in `except` set their own limit.
 */
export function limitBody(except: readonly string[] = []): MiddlewareHandler {
  const limit = bodyLimit({
    maxSize: MAX_JSON_BODY_BYTES,
    onError: () => {
      throw errors.invalidRequest();
    },
  });
  return (c, next) => (except.includes(c.req.path) ? next() : limit(c, next));
}

/** Maps every failure to ErrorResponse. Unknown errors become 500 and are logged without bodies. */
export function onError(logger: Logger) {
  return (err: Error, c: Context<HonoEnv>) => {
    const requestId = c.get('requestId');
    let appError: AppError;
    if (err instanceof AppError) {
      appError = err;
    } else if (err instanceof HTTPException && err.status < 500) {
      // Malformed JSON and similar transport-level problems from the validator.
      appError = errors.invalidRequest();
    } else {
      logger.error(errorFields(err), 'unhandled error');
      appError = isConnectionLost(err) ? errors.databaseUnavailable() : errors.internal();
    }
    c.set('errorCode', appError.code);
    for (const [name, value] of Object.entries(appError.headers)) c.header(name, value);
    return c.json(errorBody(appError, requestId), appError.status);
  };
}
