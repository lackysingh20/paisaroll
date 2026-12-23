import type { MiddlewareHandler } from 'hono';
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
