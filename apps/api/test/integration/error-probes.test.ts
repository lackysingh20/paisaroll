import type { RouteConfig } from '@hono/zod-openapi';
import { appRoutes } from '@paisaroll/contracts';
import { adminRoutes } from '@paisaroll/contracts/admin';
import { describe, expect, it } from 'vitest';
import { MAX_JSON_BODY_BYTES } from '../../src/core/http';
import { useAdminHarness } from '../support/admin-harness';
import { IAP_HEADER } from '../../src/admin/iap';

/**
 * Requests no app would send, to every route of both apis. Nothing is asserted about the answer
 * here: the harness refuses any that the contract and api.md don't have (support/declared-errors.ts).
 */
const h = useAdminHarness();
const NOBODY = '00000000-0000-4000-8000-000000000009';

const PROBES = [
  'a real-looking id',
  'a bad id',
  'a bad query',
  'broken JSON',
  'the wrong JSON',
  'too much',
];

function request(route: RouteConfig, probe: string, headers: Record<string, string>) {
  const id = probe === 'a bad id' ? '%E0%A4%A' : NOBODY;
  const path = route.path.replace(/\{[^}]+\}/g, id);
  const query = probe === 'a bad query' ? '?limit=0&cursor=~&cycle=never&days=x&from=x&to=x' : '';
  const body = {
    'broken JSON': '{',
    'the wrong JSON': '{"nobody":["asked"]}',
    'too much': JSON.stringify({ text: 'a'.repeat(MAX_JSON_BODY_BYTES) }),
  }[probe];
  const method = route.method.toUpperCase();
  return {
    path: path + query,
    init: {
      method,
      headers: {
        ...headers,
        'x-forwarded-for': '203.0.113.10, 35.191.0.1',
        'content-type': 'application/json',
      },
      ...(body && method !== 'GET' ? { body } : {}),
    },
  };
}

describe('every route answers a bad request the way its contract says', () => {
  it.each(PROBES)('app api: %s', async (probe) => {
    let answered = 0;
    for (const route of appRoutes as readonly RouteConfig[]) {
      // A fresh member each time: some routes end the session or the account.
      const me = await h.signIn(`+9198${String(10_000_000 + answered)}`);
      for (const token of [me.tokens.accessToken, null]) {
        const { path, init } = request(
          route,
          probe,
          token ? { authorization: `Bearer ${token}` } : {},
        );
        const res = await h.app.request(path, init);
        expect(res.status, `${init.method} ${path}`).toBeLessThan(500);
      }
      answered += 1;
      h.clock.advance(31_000);
    }
    expect(answered).toBe(appRoutes.length);
  });

  it.each(PROBES)('admin-api: %s', async (probe) => {
    for (const route of adminRoutes as readonly RouteConfig[]) {
      const staff = await h.addStaff('admin');
      const signedIn = { [IAP_HEADER]: h.iap.assertion(staff, h.nowSeconds()) };
      for (const headers of [signedIn, {}]) {
        const { path, init } = request(route, probe, headers);
        const res = await h.admin.request(path, init);
        expect(res.status, `${init.method} ${path}`).toBeLessThan(500);
      }
    }
  });
});
