import { schema } from '@paisaroll/db';
import { sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { IAP_HEADER } from '../../src/admin/iap';
import { useAdminHarness, type Role } from '../support/admin-harness';
import { DOC_VERSION } from '../support/harness';
import {
  answers,
  ev,
  expense,
  istDay,
  newUser,
  push,
  rs,
  setUpTracker,
  takeQuiz,
} from './domain/helpers';

/**
 * Who may call each route, for every route in the two OpenAPI specs. A route with no entry here
 * fails the first test, so a new one can't ship without someone deciding who may call it.
 *
 * The specs are read as files, not through the contract's route lists, because they are what the
 * app and the console are generated from.
 */
const h = useAdminHarness();

interface Operation {
  security?: unknown[];
}
function operations(file: string): Map<string, Operation> {
  const url = new URL(`../../../../packages/contracts/openapi/${file}`, import.meta.url);
  const spec = JSON.parse(readFileSync(url, 'utf8')) as {
    paths: Record<string, Record<string, Operation>>;
  };
  return new Map(
    Object.entries(spec.paths).flatMap(([path, methods]) =>
      Object.entries(methods).map(([method, op]) => [`${method.toUpperCase()} ${path}`, op]),
    ),
  );
}
const memberOps = operations('openapi.json');
const adminOps = operations('admin-openapi.json');

// ---- what each route is ----

/** One of B's things, made by `seed`. */
type Owned = 'goal' | 'bill' | 'statement' | 'checkin' | 'export';
type MemberRoute =
  /** No token needed. Why it's safe is api.md rule 5. */
  | { who: 'public' }
  /** Acts on the caller only: there is no id to point at someone else. */
  | { who: 'self'; body?: (deviceId: string) => unknown }
  /** Takes the id of something one member owns. */
  | { who: 'owner'; owned: Owned; body?: (deviceId: string) => unknown };

const today = () => istDay(h.clock.now());
const self = (body?: (deviceId: string) => unknown): MemberRoute => ({
  who: 'self',
  ...(body ? { body } : {}),
});
const owner = (owned: Owned, body?: (deviceId: string) => unknown): MemberRoute => ({
  who: 'owner',
  owned,
  ...(body ? { body } : {}),
});
const open: MemberRoute = { who: 'public' };

const MEMBER: Record<string, MemberRoute> = {
  'GET /health': open,
  'GET /config': open,
  'POST /metrics/funnel': open,
  'POST /auth/otp/send': open,
  'POST /auth/otp/verify': open,
  'POST /auth/refresh': open,
  'POST /web/privacy/delete/otp': open,
  'POST /web/privacy/delete': open,
  'POST /webhooks/revenuecat': open,

  'POST /auth/logout': self(() => ({})),
  'GET /me': self(),
  'PATCH /me': self(() => ({ name: 'Asha' })),
  // A code it was never sent: 410. authz.test.ts has B's real code used by A.
  'POST /me/phone': self(() => ({
    otpRequestId: randomUUID(),
    code: '123456',
    phone: '+919833333333',
  })),
  'GET /me/moments': self(),
  'PUT /me/moments/{moment}': self(),
  'GET /consents': self(),
  'PUT /consents/{type}': self(() => ({ status: 'granted', documentVersion: DOC_VERSION })),
  'GET /devices': self(),
  'PUT /devices/push-token': self(() => ({ expoPushToken: 'ExponentPushToken[a]' })),
  'GET /notification-prefs': self(),
  'PUT /notification-prefs': self(() => ({
    daily: false,
    dailyTime: '20:00',
    bills: false,
    salaryDay: false,
    checkin: false,
    goalsLevels: false,
    coinsInvites: false,
  })),
  'POST /privacy/export': self(() => ({ otpRequestId: randomUUID(), code: '123456' })),
  'POST /privacy/delete': self(() => ({
    otpRequestId: randomUUID(),
    code: '123456',
    confirm: true,
  })),
  'POST /privacy/delete/cancel': self(),
  'GET /entitlements': self(),
  'GET /profile/financial': self(),
  'PUT /profile/financial': self(() => ({
    answers: answers(),
    source: 'plan_inputs',
    baseVersion: 1,
  })),
  'GET /assessment': self(),
  'GET /plan/current': self(),
  'GET /plan/history': self(),
  'GET /tracker/profile': self(),
  'PUT /tracker/profile': self(() => ({ salaryDay: 5 })),
  'GET /tracker/summary': self(),
  'PUT /tracker/balance': self(() => ({ amountPaise: rs(9_000) })),
  'GET /cycles': self(),
  'GET /categories/map': self(),
  'PUT /categories/map': self(() => ({ remaps: [{ category: 'food', bucket: 'lifestyle' }] })),
  'POST /entries': self((deviceId) => ({
    deviceId,
    clientTime: h.clock.now().toISOString(),
    outboxOldestAgeSec: 0,
    events: [ev.create(h, expense(h, rs(100)))],
  })),
  'GET /entries': self(),
  'GET /cycles/{start}/entries': self(),
  'POST /parser/corrections': self(() => ({
    corrections: [{ phrase: 'chai', category: 'food', engineVersion: '1' }],
  })),
  'GET /goals': self(),
  'POST /goals': self(() => ({ kind: 'emergency' })),
  'GET /bills': self(),
  'POST /bills': self(() => ({ name: 'Power', amountPaise: rs(900), dueDay: 20 })),
  // Multipart; without a file it stops at 400. statements.test.ts uploads real ones.
  'POST /statements': self(),
  'GET /statements': self(),
  'GET /insights/summary': self(),
  'GET /insights/today': self(),
  'GET /insights/daymap': self(),
  'GET /insights/year': self(),
  'GET /insights/money-type': self(),
  'GET /insights/report-card': self(),
  'GET /insights/monthly-read': self(),
  'GET /insights/monthly-reads': self(),
  'GET /streak': self(),
  'POST /streak/freezes': self(),
  'GET /coins': self(),
  'GET /coins/history': self(),
  'GET /coins/pending': self(),
  'GET /badges': self(),
  'GET /themes': self(),
  'POST /themes/{theme}/purchase': self(),
  'PUT /themes/selected': self(() => ({ theme: 'classic' })),
  'GET /referrals': self(),
  'GET /checkins/current': self(),

  'GET /privacy/export/{id}': owner('export'),
  'PATCH /goals/{id}': owner('goal', () => ({ name: 'Mine now' })),
  'DELETE /goals/{id}': owner('goal'),
  'GET /goals/{id}/deposits': owner('goal'),
  'POST /goals/{id}/deposits': owner('goal', () => ({
    direction: 'deposit',
    amountPaise: rs(500),
    depositDate: today(),
  })),
  'PATCH /bills/{id}': owner('bill', () => ({ name: 'Mine now' })),
  'DELETE /bills/{id}': owner('bill'),
  'POST /bills/{id}/paid': owner('bill', () => ({})),
  'POST /bills/{id}/skip': owner('bill'),
  'POST /statements/{id}/apply': owner('statement', () => ({ bills: [], spends: [] })),
  'DELETE /statements/{id}/data': owner('statement'),
  'POST /checkins/{id}/complete': owner('checkin'),
};

/** The lowest role each console route needs; `null` is open. From auth-sessions §8, PRD §13.1. */
const STAFF: Record<string, Role | null> = {
  'GET /health': null,
  'GET /admin/me': 'viewer',
  'GET /admin/users/search': 'viewer',
  'POST /admin/users/search': 'viewer',
  'GET /admin/users/{id}': 'viewer',
  'GET /admin/users/{id}/tracker': 'viewer',
  'GET /admin/users/{id}/coins': 'viewer',
  'GET /admin/users/{id}/referrals': 'viewer',
  'GET /admin/users/{id}/notifications': 'viewer',
  'POST /admin/users/{id}/reveal': 'support',
  'POST /admin/users/{id}/sessions/revoke': 'support',
  'POST /admin/users/{id}/otp/unlock': 'support',
  'POST /admin/users/{id}/consents/{type}/withdraw': 'support',
  'GET /admin/privacy/requests': 'viewer',
  'POST /admin/privacy/requests/{id}/retry': 'support',
  'GET /admin/privacy/requests/{id}/notes': 'support',
  'POST /admin/privacy/requests/{id}/notes': 'support',
  'POST /admin/coins/adjust': 'admin',
  'GET /admin/referrals/review': 'viewer',
  'POST /admin/referrals/{id}/decision': 'support',
  'GET /admin/config': 'viewer',
  'PUT /admin/config': 'admin',
  'GET /admin/config/versions': 'viewer',
  'GET /admin/config/schema': 'viewer',
  'GET /admin/config/keys/{key}/history': 'viewer',
  'GET /admin/content': 'viewer',
  'PUT /admin/content/{key}': 'support',
  'POST /admin/content/{key}/publish': 'admin',
  'POST /admin/content/{key}/rollback': 'admin',
  'GET /admin/content/{key}/versions': 'viewer',
  'GET /admin/audit': 'viewer',
  'GET /admin/audit/export': 'admin',
  'GET /admin/staff': 'admin',
  'POST /admin/staff': 'admin',
  'PATCH /admin/staff/{id}': 'admin',
};

// ---- helpers ----

const split = (key: string) => key.split(' ') as [method: string, path: string];
const samplePath = (path: string, id: string = randomUUID()) =>
  path
    .replace('{id}', id)
    .replace('{type}', 'marketing')
    .replace('{moment}', 'analytics_card')
    .replace('{theme}', 'sunset')
    .replace('{start}', '2026-12-01')
    .replace('{key}', 'faq.sample');
const IDEMPOTENCY = { 'idempotency-key': '0b9f7a52-3a53-4f0e-9d0c-3c1f0e6b7a11' };

const memberRoutes = Object.entries(MEMBER);
const secured = memberRoutes.filter(([, r]) => r.who !== 'public').map(([key]) => key);
const selfRoutes = memberRoutes.flatMap(([key, r]) =>
  r.who === 'self' ? [[key, r] as const] : [],
);
const ownerRoutes = memberRoutes.flatMap(([key, r]) =>
  r.who === 'owner' ? [[key, r] as const] : [],
);
const staffRoutes = Object.entries(STAFF).flatMap(([key, role]) =>
  role ? [[key, role] as const] : [],
);

/** B: a member with one of everything, each value easy to spot in someone else's response. */
async function seed() {
  const b = await newUser(h);
  await takeQuiz(b, { salary: 76_543 });
  await setUpTracker(b, { balancePaise: 4_242_400 });
  await b.as('PATCH', '/me', { name: 'Zubeida Marker', email: 'zubeida.marker@example.in' });
  const goal = await b.as('POST', '/goals', {
    kind: 'custom',
    tile: 'trip',
    name: 'Zanskar marker',
    targetPaise: 7_654_300,
    targetDate: '2027-12-01',
  });
  expect(goal.status).toBe(201);
  const bill = await b.as('POST', '/bills', {
    name: 'Zeta marker rent',
    amountPaise: 1_357_900,
    dueDay: 10,
  });
  expect(bill.status).toBe(201);
  const entry = await push(h, b, [ev.create(h, expense(h, 246_800, { note: 'zoo marker' }))]);
  expect(entry.status).toBe(200);

  const now = h.clock.now();
  const in7Days = new Date(now.getTime() + 7 * 86_400_000);
  const [consent] = await h.db
    .insert(schema.consents)
    .values({
      userId: b.id,
      type: 'statement_processing',
      status: 'granted',
      documentVersion: DOC_VERSION,
    })
    .returning();
  const [statement] = await h.db
    .insert(schema.statements)
    .values({
      userId: b.id,
      consentId: consent!.id,
      bank: 'HDFC',
      status: 'parsed',
      pattern: { billKeys: [] },
    })
    .returning();
  const [checkin] = await h.db
    .insert(schema.weeklyCheckins)
    .values({
      userId: b.id,
      weekEnding: today(),
      cards: [],
      availableAt: now,
      availableUntil: in7Days,
    })
    .returning();
  const [exported] = await h.db
    .insert(schema.privacyRequests)
    .values({ userId: b.id, kind: 'export', status: 'queued', requestedAt: now, dueAt: in7Days })
    .returning();

  const ids: Record<Owned, string> = {
    goal: goal.body.id,
    bill: bill.body.id,
    statement: statement!.id,
    checkin: checkin!.id,
    export: exported!.id,
  };
  const markers = [
    b.id,
    b.phone,
    b.phone.slice(3),
    b.code,
    b.deviceId,
    'marker',
    ...['7654300', '4242400', '1357900', '246800'],
    ...Object.values(ids),
  ];
  return { b, ids, markers };
}

/** Everything the database holds for a member, to prove another member's call changed none of it. */
async function rowsOf(userId: string) {
  const { rows: tables } = await h.pool.query<{ table_name: string }>(
    `select table_name from information_schema.columns
     where table_schema = 'public' and column_name = 'user_id' order by 1`,
  );
  const out: Record<string, unknown> = {};
  for (const { table_name: table } of tables) {
    const { rows } = await h.db.execute(
      sql`select to_jsonb(t) as row from ${sql.identifier(table)} t where user_id = ${userId} order by 1`,
    );
    out[table] = rows;
  }
  out.users = (
    await h.db.execute(sql`select to_jsonb(t) as row from users t where id = ${userId}`)
  ).rows;
  expect(tables.length).toBeGreaterThan(15);
  return out;
}

function expectNoneOf(markers: string[], body: unknown, sentId?: string) {
  const text = JSON.stringify(body ?? null);
  for (const marker of markers) {
    if (marker !== sentId) expect(text).not.toContain(marker);
  }
}

// ---- the matrix ----

describe('the matrix covers the OpenAPI specs', () => {
  it('has an entry for every member route, and no entry for a route that is gone', () => {
    expect(Object.keys(MEMBER).sort()).toEqual([...memberOps.keys()].sort());
  });

  it('has an entry for every console route, and no entry for a route that is gone', () => {
    expect(Object.keys(STAFF).sort()).toEqual([...adminOps.keys()].sort());
  });

  it('agrees with the spec on which routes need a token', () => {
    for (const [key, op] of memberOps) {
      expect(Boolean(op.security?.length), key).toBe(MEMBER[key]?.who !== 'public');
    }
    for (const [key, op] of adminOps) {
      expect(Boolean(op.security?.length), key).toBe(STAFF[key] !== null);
    }
  });

  it('treats every member route with an {id} as owned by one member', () => {
    for (const [key, route] of memberRoutes) {
      expect(route.who === 'owner', key).toBe(key.includes('{id}'));
    }
  });
});

describe('member routes', () => {
  it.each(secured)('%s: no token is 401', async (key) => {
    const [method, path] = split(key);
    const res = await h.call(method, samplePath(path), method === 'GET' ? {} : { body: {} });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthorized');
  });

  it.each(secured)('%s: staff are refused, with either header', async (key) => {
    const [method, path] = split(key);
    const admin = await h.addStaff('admin');
    const assertion = h.iap.assertion(admin, h.nowSeconds());
    const body = method === 'GET' ? {} : { body: {} };
    const asIap = await h.call(method, samplePath(path), {
      ...body,
      headers: { [IAP_HEADER]: assertion },
    });
    const asBearer = await h.call(method, samplePath(path), { ...body, token: assertion });
    expect([asIap.status, asBearer.status]).toEqual([401, 401]);
  });

  it.each(ownerRoutes)('%s: another member gets 404 and nothing changes', async (key, route) => {
    const [method, path] = split(key);
    const { b, ids, markers } = await seed();
    const a = await newUser(h);
    await takeQuiz(a);
    await setUpTracker(a);
    // Signing A in moves the clock, so only B's rows are compared.
    const before = await rowsOf(b.id);
    const id = ids[route.owned];
    const target = samplePath(path, id);

    const res = await a.as(method, target, route.body?.(a.deviceId), IDEMPOTENCY);
    expect(res.status).toBe(404);
    expectNoneOf(markers, res.body, id);
    expect(await rowsOf(b.id)).toEqual(before);

    // The same call by B works, so the 404 is about who asked and not about the request.
    const own = await b.as(method, target, route.body?.(b.deviceId), IDEMPOTENCY);
    expect(own.status, JSON.stringify(own.body)).toBeLessThan(300);
  });

  it.each(selfRoutes)('%s: answers and changes only the caller', async (key, route) => {
    const [method, path] = split(key);
    const { b, markers } = await seed();
    const a = await newUser(h);
    await takeQuiz(a);
    await setUpTracker(a);
    await a.as('PUT', '/consents/parser_improvement', {
      status: 'granted',
      documentVersion: DOC_VERSION,
    });
    const before = await rowsOf(b.id);
    const res = await a.as(method, samplePath(path), route.body?.(a.deviceId), IDEMPOTENCY);
    expect(res.status).toBeLessThan(500);
    expect([401, 403]).not.toContain(res.status);
    // A request the contract refuses never reaches the handler, so it would prove nothing.
    if (key !== 'POST /statements') expect(res.body?.error?.code).not.toBe('invalid_request');
    expectNoneOf(markers, res.body);
    expect(await rowsOf(b.id)).toEqual(before);
  });
});

describe('console routes', () => {
  it.each(staffRoutes)('%s: no assertion is 401', async (key) => {
    const [method, path] = split(key);
    const body = method === 'GET' ? {} : { body: {} };
    const res = await h.adminCall(method, samplePath(path), body);
    expect(res.status).toBe(401);
  });

  it.each(staffRoutes)('%s: a member is refused, with either header', async (key) => {
    const [method, path] = split(key);
    const member = await newUser(h);
    const token = (await h.signIn(member.phone, { deviceId: member.deviceId })).tokens.accessToken;
    const body = method === 'GET' ? {} : { body: {} };
    const asBearer = await h.adminCall(method, samplePath(path), {
      ...body,
      headers: { authorization: `Bearer ${token}` },
    });
    const asIap = await h.adminCall(method, samplePath(path), { ...body, assertion: token });
    expect([asBearer.status, asIap.status]).toEqual([401, 401]);
  });

  const RANK: Role[] = ['viewer', 'support', 'admin'];
  it.each(staffRoutes)('%s: roles below %s are 403', async (key, lowest) => {
    const [method, path] = split(key);
    for (const role of RANK) {
      const as = await h.addStaff(role);
      const body = method === 'GET' ? {} : { body: {} };
      const res = await h.adminCall(method, samplePath(path), { ...body, as });
      expect(res.status === 403, `${role}: ${res.status}`).toBe(
        RANK.indexOf(role) < RANK.indexOf(lowest),
      );
    }
  });

  it('no member or console route is served by the other service', async () => {
    const admin = await h.addStaff('admin');
    const member = await h.signIn('+919811112222');
    for (const [key] of staffRoutes) {
      const [method, path] = split(key);
      const res = await h.call(method, samplePath(path), { token: member.tokens.accessToken });
      expect(res.status, key).toBe(404);
    }
    for (const key of secured) {
      const [method, path] = split(key);
      const res = await h.adminCall(method, samplePath(path), { as: admin });
      expect(res.status, key).toBe(404);
    }
  });
});
