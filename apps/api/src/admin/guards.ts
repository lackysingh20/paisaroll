import type { RouteConfig, z } from '@hono/zod-openapi';
import type { MiddlewareHandler } from 'hono';
import { errors } from '../core/errors';
import { adminErrors, type AdminEnv } from './http';

const SAFE = /^(GET|HEAD|OPTIONS)$/;

/**
 * CSRF (security.md §8; PROPOSED). IAP signs any request that carries its sign-in cookie, so a page
 * on another site could make the browser send a write. A write is refused when the browser says it
 * isn't same-origin (`Sec-Fetch-Site`), or, from a browser too old to say, when its `Origin` names
 * another host. A request with neither header is not from a browser page, and IAP still guards it.
 */
export function refuseCrossSiteWrites(): MiddlewareHandler<AdminEnv> {
  return async (c, next) => {
    if (!SAFE.test(c.req.method)) {
      const site = c.req.header('sec-fetch-site');
      const origin = c.req.header('origin');
      if (site !== undefined) {
        if (site !== 'same-origin') throw adminErrors.forbidden();
      } else if (origin !== undefined && hostOf(origin) !== c.req.header('host')) {
        throw adminErrors.forbidden();
      }
    }
    await next();
  };
}

function hostOf(origin: string): string | null {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

/**
 * Strict bodies (security.md §8: "unknown keys rejected"). The contract's objects strip unknown
 * keys, so a key it doesn't have is a 400 here, checked at the top level of the JSON body.
 */
export function refuseUnknownKeys(route: RouteConfig): MiddlewareHandler<AdminEnv> | null {
  const media = route.request?.body?.content?.['application/json'] as
    { schema?: z.ZodType } | undefined;
  const shape = (media?.schema as { shape?: Record<string, unknown> } | undefined)?.shape;
  if (!shape) return null;
  const known = new Set(Object.keys(shape));
  return async (c, next) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      body = undefined; // Not JSON: the route's own validation answers 400.
    }
    if (body && typeof body === 'object' && !Array.isArray(body)) {
      if (Object.keys(body).some((k) => !known.has(k))) throw errors.invalidRequest();
    }
    await next();
  };
}
