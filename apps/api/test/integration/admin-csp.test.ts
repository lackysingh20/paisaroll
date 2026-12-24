import type { RouteConfig } from '@hono/zod-openapi';
import { adminRoutes } from '@paisaroll/contracts/admin';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAdminRoutes } from '../../src/admin';
import { IAP_HEADER } from '../../src/admin/iap';
import { createAdminApp } from '../../src/app';
import { useAdminHarness } from '../support/admin-harness';

/**
 * security.md §8, "Admin web headers": every answer from admin.paisaroll.com carries a strict
 * Content-Security-Policy and can't be framed. The load balancer sends /admin/* to admin-api and
 * everything else to admin-web (nginx), so both are asked here, errors included.
 */
const repo = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));

function policy(headers: Headers): Record<string, string> {
  return Object.fromEntries(
    (headers.get('content-security-policy') ?? '')
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .map(([name, ...values]) => [name!, values.join(' ')]),
  );
}

describe('admin-web, as nginx serves it', () => {
  let nginx: StartedTestContainer;
  let origin: string;

  beforeAll(async () => {
    // The image the Dockerfile ships on, so the test follows its pin.
    const image = /^FROM (\S*nginx\S*)$/m.exec(readFileSync(repo('apps/admin/Dockerfile'), 'utf8'));
    nginx = await new GenericContainer(image![1]!)
      .withCopyFilesToContainer([
        {
          source: repo('infra/docker/admin-web/nginx.conf'),
          target: '/etc/nginx/conf.d/default.conf',
        },
        { source: repo('apps/admin/index.html'), target: '/usr/share/nginx/html/index.html' },
      ])
      .withCopyContentToContainer([
        { content: 'export {};', target: '/usr/share/nginx/html/assets/index-abc.js' },
      ])
      .withExposedPorts(8080)
      .withWaitStrategy(Wait.forHttp('/health', 8080))
      .start();
    origin = `http://${nginx.getHost()}:${nginx.getMappedPort(8080)}`;
  }, 120_000);
  afterAll(() => nginx?.stop());

  it.each<[string, number, string, RequestInit?]>([
    ['the page', 200, '/'],
    ['a console path', 200, '/users/0193a1b2'],
    ['a script', 200, '/assets/index-abc.js'],
    ['the health check', 200, '/health'],
    ['a missing asset', 404, '/assets/gone.js'],
    ['a method nginx refuses', 405, '/', { method: 'POST', body: 'x' }],
    ['a path that is too long', 414, `/${'a'.repeat(40_000)}`],
  ])('%s (%i)', async (_name, status, path, init) => {
    const res = await fetch(`${origin}${path}`, init);
    await res.arrayBuffer();
    expect(res.status).toBe(status);
    const csp = policy(res.headers);
    expect(csp).toMatchObject({
      'default-src': "'self'",
      'object-src': "'none'",
      'base-uri': "'none'",
      'frame-ancestors': "'none'",
    });
    expect(Object.values(csp).join(' ')).not.toMatch(/unsafe|\*|https?:/);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });
});

describe('admin-api', () => {
  const h = useAdminHarness();
  const app = createAdminApp(h.adminDeps, createAdminRoutes(h.adminDeps));

  // An answer from here is data, never a page, so nothing at all may load or frame it.
  const expectLocked = (res: Response) => {
    expect(policy(res.headers)).toEqual({ 'default-src': "'none'", 'frame-ancestors': "'none'" });
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  };

  const secured = (adminRoutes as readonly RouteConfig[]).filter((r) => r.security?.length);
  const all = secured.map(
    (r) =>
      [
        r.method.toUpperCase(),
        r.path.replace(/\{[^}]+\}/g, '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f'),
      ] as const,
  );

  it.each(all)('%s %s, signed in and not', async (method, path) => {
    const refused = await app.request(path, { method });
    expect(refused.status).toBe(401);
    expectLocked(refused);
    const staff = await h.addStaff('admin');
    expectLocked(
      await app.request(path, {
        method,
        headers: { [IAP_HEADER]: h.iap.assertion(staff, h.nowSeconds()) },
      }),
    );
  });

  it('the health check, an unknown path and the audit CSV', async () => {
    expectLocked(await app.request('/health'));
    const lost = await app.request('/nowhere');
    expect(lost.status).toBe(404);
    expectLocked(lost);
    const staff = await h.addStaff('admin');
    const csv = await app.request(
      '/admin/audit/export?from=2026-12-01T00:00:00Z&to=2026-12-07T00:00:00Z',
      { headers: { [IAP_HEADER]: h.iap.assertion(staff, h.nowSeconds()) } },
    );
    expect([csv.status, csv.headers.get('content-type')]).toEqual([
      200,
      expect.stringContaining('text/csv'),
    ]);
    expectLocked(csv);
  });
});
