import type { RouteConfig } from '@hono/zod-openapi';
import { adminRoutes } from '@paisaroll/contracts/admin';
import { describe, expect, it } from 'vitest';
import { MIN_ROLE } from '../../src/admin/roles';
import { honoPath } from '../../src/core/router';
import { useAdminHarness, type Role } from '../support/admin-harness';
import { FakeIap } from '../support/iap';
import { uuid } from '../support/harness';

const h = useAdminHarness();

const ROLES: Role[] = ['viewer', 'support', 'admin'];
const RANK: Record<Role, number> = { viewer: 0, support: 1, admin: 2 };

/**
 * The expected lowest role per operation, written out here on purpose: the matrix checks the
 * server's `MIN_ROLE` against this spec (auth-sessions §8, PRD §13.1), not against itself.
 */
const EXPECTED: Record<string, Role> = {
  adminGetMe: 'viewer',
  adminSearchUsers: 'viewer',
  adminGetUser: 'viewer',
  adminRevealUser: 'support',
  adminRevokeSessions: 'support',
  adminUnlockOtp: 'support',
  adminListPrivacyRequests: 'viewer',
  adminAdjustCoins: 'admin',
  adminListReferralReviews: 'viewer',
  adminDecideReferral: 'support',
  adminGetConfig: 'viewer',
  adminPublishConfig: 'admin',
  adminListContent: 'viewer',
  // A save is a draft since CC-1 D: PRD §13.1 gives support "edit drafts", the contract "support or admin".
  adminPutContent: 'support',
  adminListAudit: 'viewer',
  adminFindUser: 'viewer',
  adminGetUserTracker: 'viewer',
  adminListUserCoins: 'viewer',
  adminListUserReferrals: 'viewer',
  adminListUserNotifications: 'viewer',
  adminWithdrawConsent: 'support',
  adminRetryPrivacyRequest: 'support',
  adminListPrivacyNotes: 'support',
  adminAddPrivacyNote: 'support',
  adminListConfigVersions: 'viewer',
  adminGetConfigSchema: 'viewer',
  adminListConfigKeyHistory: 'viewer',
  adminPublishContent: 'admin',
  adminRollbackContent: 'admin',
  adminListContentVersions: 'viewer',
  adminExportAudit: 'admin',
  adminListStaff: 'admin',
  adminCreateStaff: 'admin',
  adminUpdateStaff: 'admin',
};

const routes = adminRoutes as readonly RouteConfig[];
const secured = routes.filter((r) => r.security?.length);
const ops = secured.map((r) => [r.method.toUpperCase(), r.path, r.operationId!] as const);
const samplePath = (path: string) =>
  honoPath(path).replace(':id', uuid()).replace(':key', 'faq.sample');
const bodyFor = (method: string) => (method === 'GET' ? {} : { body: {} });

describe('admin contract coverage', () => {
  it('secures every admin route except /health', () => {
    for (const route of routes) {
      expect(Boolean(route.security?.length), `${route.method} ${route.path}`).toBe(
        route.path !== '/health',
      );
    }
  });

  it('gives every secured operation a role, and no role to an operation that does not exist', () => {
    const operations = ops.map(([, , op]) => op).sort();
    expect(Object.keys(MIN_ROLE).sort()).toEqual(operations);
    expect(Object.keys(EXPECTED).sort()).toEqual(operations);
  });
});

describe('IAP assertion on every route (auth-sessions §8)', () => {
  it('serves /health without an assertion', async () => {
    const res = await h.adminCall('GET', '/health');
    expect(res.status).toBe(200);
  });

  it.each(ops)('%s %s → 401 without an assertion', async (method, path) => {
    const res = await h.adminCall(method, samplePath(path), bodyFor(method));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthorized');
  });

  it.each(ops)('%s %s → 401 with an assertion signed by another key', async (method, path) => {
    const staff = await h.addStaff('admin');
    const forged = new FakeIap(h.iap.kid).assertion(staff, h.nowSeconds());
    const res = await h.adminCall(method, samplePath(path), {
      ...bodyFor(method),
      assertion: forged,
    });
    expect(res.status).toBe(401);
  });

  it('refuses an assertion for another audience or one that has expired', async () => {
    const staff = await h.addStaff('admin');
    const t = h.nowSeconds();
    const otherAud = h.iap.assertion(staff, t, {
      claims: { aud: '/projects/1/global/backendServices/2' },
    });
    const expired = h.iap.assertion(staff, t - 3600, { claims: { exp: t - 60 } });
    expect((await h.adminCall('GET', '/admin/me', { assertion: otherAud })).status).toBe(401);
    expect((await h.adminCall('GET', '/admin/me', { assertion: expired })).status).toBe(401);
  });

  it('never trusts the unsigned x-goog-authenticated-user-* headers', async () => {
    const staff = await h.addStaff('admin');
    const res = await h.adminCall('GET', '/admin/me', {
      headers: {
        'x-goog-authenticated-user-email': `accounts.google.com:${staff.email}`,
        'x-goog-authenticated-user-id': staff.sub,
      },
    });
    expect(res.status).toBe(401);
  });

  it('answers 401 under /admin even for a path the contract does not have', async () => {
    expect((await h.adminCall('GET', '/admin/nope')).status).toBe(401);
    const staff = await h.addStaff('viewer');
    expect((await h.adminCall('GET', '/admin/nope', { as: staff })).status).toBe(404);
  });
});

describe('staff lookup', () => {
  it('refuses a signed-in Google account that is not staff', async () => {
    const res = await h.adminCall('GET', '/admin/me', {
      as: { sub: 'accounts.google.com:999', email: 'stranger@gmail.com' },
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('refuses inactive staff, bound or not', async () => {
    const bound = await h.addStaff('admin', { active: false });
    expect((await h.adminCall('GET', '/admin/me', { as: bound })).status).toBe(403);
    const unbound = await h.addStaff('admin', { active: false, bound: false });
    expect((await h.adminCall('GET', '/admin/me', { as: unbound })).status).toBe(403);
    expect((await h.staffRow(unbound.id))?.sub).toBeNull();
  });

  it('binds sub at first sign-in by email, regardless of case, and audits it once', async () => {
    const staff = await h.addStaff('support', { email: 'Asha.Rao@PaisaRoll.com', bound: false });
    const as = { sub: staff.sub, email: 'asha.rao@paisaroll.com' };

    const first = await h.adminCall('GET', '/admin/me', { as });
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ id: staff.id, email: 'Asha.Rao@PaisaRoll.com', role: 'support' });
    expect((await h.staffRow(staff.id))?.sub).toBe(staff.sub);

    expect((await h.adminCall('GET', '/admin/me', { as })).status).toBe(200);
    const binds = await h.auditRows('staff.bind');
    expect(binds).toHaveLength(1);
    expect(binds[0]).toMatchObject({ actorType: 'staff', actor: staff.id, targetUserId: null });
    expect(binds[0]!.details).toEqual({ requestId: first.headers.get('x-request-id') });
  });

  it('uses sub, not email, once bound: a new email on the same account still works', async () => {
    const staff = await h.addStaff('viewer');
    const res = await h.adminCall('GET', '/admin/me', {
      as: { sub: staff.sub, email: 'renamed@paisaroll.com' },
    });
    expect(res.status).toBe(200);
    expect(res.body.email).toBe(staff.email);
  });

  it('refuses a second Google account presenting an email that is already bound', async () => {
    const staff = await h.addStaff('admin');
    const res = await h.adminCall('GET', '/admin/me', {
      as: { sub: 'accounts.google.com:other', email: staff.email },
    });
    expect(res.status).toBe(403);
  });
});

describe('role matrix: every operation, every role (testing §2.2)', () => {
  const cases = ops.flatMap(([method, path, op]) =>
    ROLES.map((role) => [method, path, role, EXPECTED[op]!] as const),
  );

  it.each(cases)('%s %s as %s (needs %s)', async (method, path, role, needed) => {
    const staff = await h.addStaff(role);
    const res = await h.adminCall(method, samplePath(path), { ...bodyFor(method), as: staff });
    if (RANK[role] < RANK[needed]) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('forbidden');
    } else {
      expect([401, 403]).not.toContain(res.status);
    }
  });

  it('writes nothing to the audit log when a role is refused', async () => {
    const viewer = await h.addStaff('viewer');
    const before = (await h.auditRows()).length;
    const res = await h.adminCall('POST', `/admin/users/${uuid()}/reveal`, {
      as: viewer,
      body: { reason: 'Support ticket 1234 asks for it' },
    });
    expect(res.status).toBe(403);
    expect(await h.auditRows()).toHaveLength(before);
  });
});
