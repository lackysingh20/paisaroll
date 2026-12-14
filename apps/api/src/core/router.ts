import type { RouteConfig } from '@hono/zod-openapi';
import type { MiddlewareHandler } from 'hono';
import type { createRouter, HonoEnv } from './http';

export type Router = ReturnType<typeof createRouter>;

/** "/consents/{type}" (OpenAPI) → "/consents/:type" (Hono). */
export function honoPath(path: string): string {
  return path.replace(/\{([^}]+)\}/g, ':$1');
}

/**
 * Puts `guardFor(route)` in front of every route the contract marks with `security`, whether or
 * not a handler is mounted yet. The contract, not each module, decides which routes need a token.
 */
export function guardSecuredRoutes(
  app: Router,
  routes: readonly RouteConfig[],
  guardFor: (route: RouteConfig) => MiddlewareHandler<HonoEnv>,
) {
  const guarded = new Set<string>();
  for (const route of routes) {
    if (!route.security?.length) continue;
    const key = `${route.method} ${route.path}`;
    if (guarded.has(key)) continue;
    guarded.add(key);
    app.on(route.method.toUpperCase(), honoPath(route.path), guardFor(route));
  }
}
