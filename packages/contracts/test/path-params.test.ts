import type { RouteConfig } from '@hono/zod-openapi';
import { describe, expect, it } from 'vitest';
import { appRoutes } from '../src';
import { adminRoutes } from '../src/admin';

/** A path value that isn't valid (an id that isn't a UUID) is refused with 400, as a bad body is. */
describe('400 on routes with a path value', () => {
  it.each([
    ['app', appRoutes],
    ['admin', adminRoutes],
  ])('is declared by every %s route that takes one', (_, routes) => {
    const missing = (routes as readonly RouteConfig[])
      .filter((r) => r.path.includes('{') && !(400 in r.responses))
      .map((r) => r.operationId);
    expect(missing).toEqual([]);
  });
});
