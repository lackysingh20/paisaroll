import type { RouteConfig } from '@hono/zod-openapi';
import { appRoutes } from '@paisaroll/contracts';
import { adminRoutes } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { createWorkerApp } from '../../src/app';
import { DAY_MS } from '../../src/core/clock';
import { honoPath } from '../../src/core/router';
import { createTaskTokenVerifier } from '../../src/core/tasks-oidc';
import { purgeKeptRecords, purgeLeftStaff } from '../../src/modules/privacy/purge';
import { useAdminHarness, type Role } from '../support/admin-harness';
import { uuid } from '../support/harness';

// Who can't use admin-api, on every route (auth-sessions §8; security.md §8.1). admin-authz.test.ts
// has the rest of the matrix: no assertion, a forged one, and every role against every route.
const h = useAdminHarness();
const REASON = 'Left the support team, ticket 5120';

const ops = (adminRoutes as readonly RouteConfig[])
  .filter((r) => r.security?.length)
  .map((r) => [r.method.toUpperCase(), r.path] as const);
const samplePath = (path: string) =>
  honoPath(path)
    .replace(':type', 'marketing')
    .replace(':key', 'faq.sample')
    .replace(/:\w+/g, () => uuid());
const bodyFor = (method: string) => (method === 'GET' ? {} : { body: {} });

const switchOff = (as: { sub: string; email: string }, id: string) =>
  h.adminCall('PATCH', `/admin/staff/${id}`, { as, body: { active: false, reason: REASON } });

describe('every admin route refuses', () => {
  it.each(ops)('%s %s: staff who have been switched off (403)', async (method, path) => {
    const gone = await h.addStaff('admin', { active: false });
    const res = await h.adminCall(method, samplePath(path), { ...bodyFor(method), as: gone });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
    expect(await h.auditRows()).toHaveLength(0);
  });

  it.each(ops)('%s %s: an assertion that has expired (401)', async (method, path) => {
    const admin = await h.addStaff('admin');
    const t = h.nowSeconds();
    const expired = h.iap.assertion(admin, t - 3600, { claims: { exp: t - 31 } });
    const res = await h.adminCall(method, samplePath(path), {
      ...bodyFor(method),
      assertion: expired,
    });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthorized');
  });

  it("a member's app token, in either header (401)", async () => {
    const member = await h.signIn('+919876543210');
    const token = member.tokens.accessToken;
    for (const [method, path] of ops) {
      const asBearer = await h.adminCall(method, samplePath(path), {
        ...bodyFor(method),
        headers: { authorization: `Bearer ${token}` },
      });
      const asAssertion = await h.adminCall(method, samplePath(path), {
        ...bodyFor(method),
        assertion: token,
      });
      expect([asBearer.status, asAssertion.status], `${method} ${path}`).toEqual([401, 401]);
    }
  });
});

describe('switching staff off (A-11)', () => {
  it('ends access on the next request, with the assertion they already hold', async () => {
    const admin = await h.addStaff('admin');
    const support = await h.addStaff('support');
    const held = h.iap.assertion(support, h.nowSeconds());
    expect((await h.adminCall('GET', '/admin/me', { assertion: held })).status).toBe(200);
    expect((await switchOff(admin, support.id)).status).toBe(200);
    expect((await h.adminCall('GET', '/admin/me', { assertion: held })).status).toBe(403);
  });

  it('writes one audit row that says who, whom, when and why', async () => {
    const admin = await h.addStaff('admin');
    const support = await h.addStaff('support');
    const res = await switchOff(admin, support.id);
    const rows = await h.auditRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      action: 'staff.update',
      actorType: 'staff',
      actor: admin.id,
      reason: REASON,
      details: {
        requestId: res.headers.get('x-request-id'),
        staffId: support.id,
        active: false,
        previousActive: true,
      },
    });
    expect(rows[0]!.at).toEqual(h.clock.now());
    expect((await h.staffRow(support.id))?.deactivatedAt).toEqual(rows[0]!.at);
  });

  it.each<[string, Role, boolean]>([
    ['a viewer', 'viewer', true],
    ['support', 'support', true],
    ['an admin who has been switched off', 'admin', false],
  ])('can’t be done by %s: nothing changes, nothing is audited', async (_who, role, active) => {
    const caller = await h.addStaff(role, { active });
    const target = await h.addStaff('support');
    expect((await switchOff(caller, target.id)).status).toBe(403);
    expect(await h.staffRow(target.id)).toMatchObject({ active: true, deactivatedAt: null });
    expect(await h.auditRows()).toHaveLength(0);
  });
});

describe('the audit log and the retention purges are out of reach', () => {
  it('admin-api can only read the audit log', () => {
    const methods = ops.filter(([, path]) => path.includes('audit')).map(([method]) => method);
    expect(methods.length).toBeGreaterThan(0);
    expect(new Set(methods)).toEqual(new Set(['GET']));
  });

  it('no call by a member or by staff deletes a row that is due for the purge', async () => {
    const longAgo = new Date(h.clock.now().getTime() - 4 * 365 * DAY_MS);
    await h.db.insert(schema.auditLog).values({
      at: longAgo,
      actorType: 'system',
      actor: 'test',
      action: 'due.for_purge',
    });
    await h.db.insert(schema.staffUsers).values({
      email: 'gone@paisaroll.com',
      role: 'support',
      active: false,
      deactivatedAt: longAgo,
      createdBy: 'test',
    });
    const due = async () => [
      (await h.auditRows('due.for_purge')).length,
      (await h.db.select().from(schema.staffUsers)).filter((s) => s.email === 'gone@paisaroll.com')
        .length,
    ];

    const member = await h.signIn('+919876543210');
    // Sign-out last: the calls before it need the session.
    const routes = [...(appRoutes as readonly RouteConfig[])].sort(
      (a, b) => Number(a.path === '/auth/logout') - Number(b.path === '/auth/logout'),
    );
    for (const { method, path } of routes) {
      await h.call(method.toUpperCase(), samplePath(path), {
        ...bodyFor(method.toUpperCase()),
        token: member.tokens.accessToken,
      });
    }
    const admin = await h.addStaff('admin');
    for (const [method, path] of ops) {
      await h.adminCall(method, samplePath(path), { ...bodyFor(method), as: admin });
    }
    expect(await due()).toEqual([1, 1]);

    // They really were due: the job's purge takes them.
    expect((await purgeKeptRecords(h.deps)).auditLog).toBe(1);
    expect(await purgeLeftStaff(h.deps)).toBe(1);
    expect(await due()).toEqual([0, 0]);
  });

  it('the app api serves no admin or job path, and the worker answers no one without a task token', async () => {
    const member = await h.signIn('+919876543210');
    const worker = createWorkerApp({
      logger: h.deps.logger,
      verifyTask: createTaskTokenVerifier({
        audience: 'https://worker.test',
        email: 'tasks-invoker@paisaroll-test.iam.gserviceaccount.com',
        clock: h.clock,
        fetchJwks: async () => [],
      }),
    });
    const paths = [
      ...ops.map(([method, path]) => [method, samplePath(path)] as const),
      ['POST', '/jobs/privacy-requests'] as const,
      ['POST', '/privacy-requests'] as const,
      ['POST', '/privacy/purge'] as const,
    ];
    for (const [method, path] of paths) {
      const res = await h.call(method, path, {
        ...bodyFor(method),
        token: member.tokens.accessToken,
      });
      expect(res.status, `${method} ${path}`).toBe(404);
      const onWorker = await worker.request(path, {
        method,
        headers: { authorization: `Bearer ${member.tokens.accessToken}` },
      });
      expect(onWorker.status, `worker ${method} ${path}`).toBe(401);
    }
  });
});
