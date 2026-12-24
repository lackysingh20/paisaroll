import { schema } from '@paisaroll/db';
import { sql } from 'drizzle-orm';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { useAdminHarness, type StaffIdentity } from '../support/admin-harness';
import { DOC_VERSION, REQUIRED_CONSENTS, uuid } from '../support/harness';

/**
 * What each admin write may do and what it leaves behind (auth-sessions.md §8). The writes come
 * from the admin OpenAPI document, so a new one fails here until it has a row in `WRITES`.
 */
const h = useAdminHarness();
const REASON = 'Ticket 4410: asked for by the member';
const PHONE = '+919876543210';
const NAME = 'Zubeida Quraishi';
const EMAIL = 'zubeida.q@example.com';
const NEW_STAFF = 'firoza.m@paisaroll.com';

interface Request {
  path?: Record<string, string>;
  body: Record<string, unknown>;
  /** The member the audit row must name. */
  member?: string;
}
interface Write {
  /** The audit action, or null for a call that changes nothing. */
  action: string | null;
  /** The console's words for it are not a reason the staff member typed. */
  noReason?: true;
  set: () => Promise<Request>;
}

async function member() {
  const m = await h.signIn(PHONE, {
    consents: [...REQUIRED_CONSENTS, { type: 'marketing', documentVersion: DOC_VERSION }],
  });
  await h.call('PATCH', '/me', {
    token: m.tokens.accessToken,
    body: { name: NAME, email: EMAIL },
  });
  return m.user.id;
}
const onMember =
  (body: Record<string, unknown> = {}) =>
  async () => {
    const id = await member();
    return { path: { id }, body: { reason: REASON, ...body }, member: id };
  };

async function overdueExport() {
  const userId = await member();
  const [row] = await h.db
    .insert(schema.privacyRequests)
    .values({
      userId,
      kind: 'export',
      status: 'queued',
      dueAt: new Date(h.clock.now().getTime() - 3_600_000),
    })
    .returning({ id: schema.privacyRequests.id });
  return { id: row!.id, userId };
}

/** One live version of a text and a draft on top of it. */
async function content() {
  const as = await h.addStaff('admin');
  const key = 'faq.coins.cash';
  const put = (body: string, baseVersion: number | null) =>
    h.adminCall('PUT', `/admin/content/${key}`, {
      as,
      body: { locale: 'en', kind: 'faq', body, baseVersion },
    });
  const publish = (version: number) =>
    h.adminCall('POST', `/admin/content/${key}/publish`, {
      as,
      body: { locale: 'en', version, reason: REASON },
    });
  await put('First text', null);
  await publish(1);
  await put('Second text', 1);
  return { key, publish };
}

const WRITES: Record<string, Write> = {
  // Searches are not audited (WS-10 open question 5; the contract says so).
  'POST /admin/users/search': {
    action: null,
    set: async () => ({ body: { userId: await member() } }),
  },
  'POST /admin/users/{id}/reveal': { action: 'user.reveal', set: onMember() },
  'POST /admin/users/{id}/sessions/revoke': { action: 'user.sessions.revoke', set: onMember() },
  'POST /admin/users/{id}/otp/unlock': { action: 'user.otp.unlock', set: onMember() },
  'POST /admin/users/{id}/consents/{type}/withdraw': {
    action: 'consent.withdraw',
    set: async () => {
      const r = await onMember({ ticketRef: 'WA-2291' })();
      return { ...r, path: { ...r.path, type: 'marketing' } };
    },
  },
  'POST /admin/privacy/requests/{id}/retry': {
    action: 'privacy_request.retry',
    set: async () => {
      const { id, userId } = await overdueExport();
      return { path: { id }, body: { reason: REASON }, member: userId };
    },
  },
  'POST /admin/privacy/requests/{id}/notes': {
    action: 'privacy_request.note',
    set: async () => {
      const { id, userId } = await overdueExport();
      return { path: { id }, body: { note: REASON }, member: userId };
    },
  },
  'POST /admin/coins/adjust': {
    action: 'coins.adjust',
    set: async () => {
      const userId = await member();
      return {
        body: { userId, coins: 50, reasonCode: 'goodwill', reason: REASON },
        member: userId,
      };
    },
  },
  'POST /admin/referrals/{id}/decision': {
    action: 'referral.decide',
    set: async () => {
      const referrerId = await member();
      const friend = await h.signIn('+919812345678');
      const [row] = await h.db
        .insert(schema.referrals)
        .values({
          referrerId,
          friendId: friend.user.id,
          attribution: 'typed',
          status: 'pending_review',
          flags: ['attestation_failed'],
        })
        .returning({ id: schema.referrals.id });
      return {
        path: { id: row!.id },
        body: { decision: 'reject', reason: REASON },
        member: referrerId,
      };
    },
  },
  'PUT /admin/config': {
    action: 'config.publish',
    set: async () => {
      const [live] = await h.db.select().from(schema.appConfig);
      return {
        body: {
          baseVersion: live!.version,
          flags: live!.flags,
          values: live!.values,
          minSupportedAppVersion: { android: '1.1.0', ios: '1.1.0' },
          reason: REASON,
        },
      };
    },
  },
  'PUT /admin/content/{key}': {
    action: 'content.save',
    noReason: true,
    set: async () => ({
      path: { key: 'faq.coins.cash' },
      body: { locale: 'en', kind: 'faq', body: 'Coins have no cash value.', baseVersion: null },
    }),
  },
  'POST /admin/content/{key}/publish': {
    action: 'content.publish',
    set: async () => {
      const { key } = await content();
      return { path: { key }, body: { locale: 'en', version: 2, reason: REASON } };
    },
  },
  'POST /admin/content/{key}/rollback': {
    action: 'content.rollback',
    set: async () => {
      const { key, publish } = await content();
      await publish(2);
      return { path: { key }, body: { locale: 'en', toVersion: 1, reason: REASON } };
    },
  },
  'POST /admin/staff': {
    action: 'staff.create',
    set: async () => ({ body: { email: NEW_STAFF, role: 'support', reason: REASON } }),
  },
  'PATCH /admin/staff/{id}': {
    action: 'staff.update',
    set: async () => {
      const { id } = await h.addStaff('support', { email: NEW_STAFF });
      return { path: { id }, body: { role: 'viewer', reason: REASON } };
    },
  },
};

function writeRoutes(): string[] {
  const url = new URL('../../../../packages/contracts/openapi/admin-openapi.json', import.meta.url);
  const { paths } = JSON.parse(readFileSync(url, 'utf8')) as {
    paths: Record<string, Record<string, unknown>>;
  };
  return Object.entries(paths).flatMap(([path, methods]) =>
    Object.keys(methods)
      .filter((method) => method !== 'get')
      .map((method) => `${method.toUpperCase()} ${path}`),
  );
}

function send(route: string, request: Request, as: StaffIdentity) {
  const [method, template] = route.split(' ') as [string, string];
  const path = template.replace(/\{([^}]+)\}/g, (_, name: string) => request.path![name]!);
  return h.adminCall(method, path, {
    as,
    body: request.body,
    headers: { 'idempotency-key': uuid() },
  });
}

/** Everything the setup wrote is not under test: only rows added from here on. */
async function auditAfter(act: () => Promise<{ status: number }>) {
  const before = new Set((await h.auditRows()).map((r) => r.id));
  const { status } = await act();
  return { status, rows: (await h.auditRows()).filter((r) => !before.has(r.id)) };
}

/** Every table, whole, so "nothing changed" means nothing. Counters of tries don't count. */
async function snapshot() {
  const { rows } = await h.pool.query<{ t: string }>(
    `select tablename as t from pg_tables where schemaname = 'public' and tablename <> 'rate_limits'`,
  );
  const all: Record<string, unknown> = {};
  for (const { t } of rows) {
    const data = await h.pool.query(`select to_jsonb(x) as r from "${t}" x order by 1`);
    all[t] = data.rows;
  }
  return all;
}

describe('every admin write in the OpenAPI document', () => {
  it('has a row in this table, and no other does', () => {
    expect(Object.keys(WRITES).sort()).toEqual(writeRoutes().sort());
  });

  it.each(Object.entries(WRITES))(
    '%s: says who, whom, why and when, with no personal data',
    async (route, write) => {
      const request = await write.set();
      const admin = await h.addStaff('admin', { email: 'meher.b@paisaroll.com' });
      const { status, rows } = await auditAfter(() => send(route, request, admin));
      expect(status).toBeLessThan(300);
      if (write.action === null) {
        expect(rows).toEqual([]);
        return;
      }
      const own = rows.filter((r) => r.action === write.action);
      expect(own).toHaveLength(1);
      expect(own[0]).toMatchObject({
        actorType: 'staff',
        actor: admin.id,
        targetUserId: request.member ?? null,
        reason: write.noReason ? null : REASON,
        at: h.clock.now(),
        details: { requestId: expect.any(String) },
      });
      const text = JSON.stringify(rows);
      const personal = [PHONE.slice(3), '9812345678', NAME, 'Zubeida', EMAIL, NEW_STAFF, 'meher.b'];
      expect(personal.filter((p) => text.includes(p))).toEqual([]);
      expect(text).not.toMatch(/[^\s"@]+@[^\s"@]+\.|\+?\b(?:91)?[6-9]\d{9}\b/);
    },
  );

  it.each(Object.entries(WRITES).filter(([, w]) => w.action !== null))(
    '%s: is undone when its audit row can’t be written',
    async (route, write) => {
      const request = await write.set();
      const admin = await h.addStaff('admin');
      const before = await snapshot();
      await h.db.execute(
        sql`alter table audit_log add constraint test_refuse check (false) not valid`,
      );
      try {
        expect((await send(route, request, admin)).status).toBe(500);
      } finally {
        await h.db.execute(sql`alter table audit_log drop constraint test_refuse`);
      }
      expect(await snapshot()).toEqual(before);
    },
  );
});

describe('only an admin changes roles, adds staff or adjusts coins', () => {
  const ADMIN_ONLY = ['PATCH /admin/staff/{id}', 'POST /admin/staff', 'POST /admin/coins/adjust'];

  it.each(ADMIN_ONLY.flatMap((r) => (['viewer', 'support'] as const).map((role) => [r, role])))(
    '%s as %s: refused, and nothing changes',
    async (route, role) => {
      const request = await WRITES[route!]!.set();
      const as = await h.addStaff(role as 'viewer' | 'support');
      const before = await snapshot();
      expect((await send(route!, request, as)).status).toBe(403);
      expect(await snapshot()).toEqual(before);
    },
  );

  it('staff can’t raise their own role, whatever else they send', async () => {
    const support = await h.addStaff('support');
    for (const body of [
      { role: 'admin', reason: REASON },
      { role: 'admin', active: true, reason: REASON, id: uuid() },
    ]) {
      const res = await h.adminCall('PATCH', `/admin/staff/${support.id}`, { as: support, body });
      expect(res.status).toBe(403);
    }
    expect((await h.staffRow(support.id))?.role).toBe('support');
  });
});

describe('the last admin', () => {
  it.each([{ role: 'support' }, { role: 'viewer' }, { active: false }])(
    'can’t do this to themselves: %o',
    async (change) => {
      const admin = await h.addStaff('admin');
      await h.addStaff('admin', { active: false }); // switched off, so no help
      const before = await snapshot();
      const res = await h.adminCall('PATCH', `/admin/staff/${admin.id}`, {
        as: admin,
        body: { ...change, reason: REASON },
      });
      expect(res.status).toBe(403);
      // The id in capitals is the same person.
      const capitals = await h.adminCall('PATCH', `/admin/staff/${admin.id.toUpperCase()}`, {
        as: admin,
        body: { ...change, reason: REASON },
      });
      expect(capitals.status).toBeGreaterThanOrEqual(400);
      expect(await snapshot()).toEqual(before);
    },
  );
});

describe('a session that is already open', () => {
  it('stops at the next request once its owner is switched off, on every write', async () => {
    const admin = await h.addStaff('admin');
    const leaver = await h.addStaff('admin');
    const held = h.iap.assertion(leaver, h.nowSeconds());
    expect((await h.adminCall('GET', '/admin/staff', { assertion: held })).status).toBe(200);
    await h.adminCall('PATCH', `/admin/staff/${leaver.id}`, {
      as: admin,
      body: { active: false, reason: REASON },
    });
    const { rows } = await auditAfter(async () => {
      for (const route of writeRoutes()) {
        const [method, path] = route.split(' ') as [string, string];
        const res = await h.adminCall(method, path.replace(/\{[^}]+\}/g, uuid()), {
          assertion: held,
          body: {},
        });
        expect(res.status, route).toBe(403);
      }
      return { status: 0 };
    });
    expect(rows).toEqual([]);
  });

  it('loses the old role’s powers at the next request after a demotion', async () => {
    const admin = await h.addStaff('admin');
    const other = await h.addStaff('admin');
    const held = h.iap.assertion(other, h.nowSeconds());
    await h.adminCall('PATCH', `/admin/staff/${other.id}`, {
      as: admin,
      body: { role: 'viewer', reason: REASON },
    });
    expect((await h.adminCall('GET', '/admin/staff', { assertion: held })).status).toBe(403);
    expect((await h.adminCall('GET', '/admin/me', { assertion: held })).body.role).toBe('viewer');
  });
});
