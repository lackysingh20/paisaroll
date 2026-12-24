import type { RouteConfig } from '@hono/zod-openapi';
import { appRoutes } from '@paisaroll/contracts';
import { adminRoutes } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { sql } from 'drizzle-orm';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { useAdminHarness } from '../support/admin-harness';
import { DOC_VERSION, REQUIRED_CONSENTS, uuid } from '../support/harness';
import {
  answers,
  ev,
  expense,
  istDay,
  newUser,
  nextPhone,
  push,
  rs,
  setUpTracker,
  takeQuiz,
} from './domain/helpers';

/**
 * Every write, sent again: a phone that never heard the answer retries (api.md rule 8). Each route
 * is sent twice in a row and, on a new account, 4 times at the same moment. A repeat must leave the
 * database as one send does. Where it doesn't, `adds` names the table and why that is meant.
 */
const h = useAdminHarness();
interface Answer {
  status: number;
  body?: unknown;
}
interface Case {
  /** Makes what the write needs and gives back the write itself. */
  ready: () => Promise<() => Promise<Answer>>;
  first: number;
  /** What a repeat hears. */
  again: number;
  /** What it may hear instead when it overlaps the first. */
  overlap?: number;
  /** Tables that also grow on a repeat, and why that is right. */
  adds?: Record<string, string>;
}
const REASON = 'Ticket 7001: the member asked for it';
const SECRET = 'Bearer rc-webhook-secret-for-tests-only';
const today = () => istDay(h.clock.now());

const PARSED = {
  bank: 'HDFC',
  period: { from: '2026-06-05', to: '2026-12-04' },
  months_covered: 6,
  transactions: [],
  salary: null,
  bills: [
    { key: 'b1', name: 'Airtel', amount_paise: rs(599), day_of_month: 12, category: 'bills' },
  ],
  pattern: {
    average_monthly_debit_paise: rs(32_000),
    monthly_totals: [{ month: '2026-11', debit_paise: rs(31_000), partial: false }],
    average_by_category: [],
    top_categories: [],
  },
  closing_balance_paise: rs(61_200),
  warnings: [],
};
let parser: Server;
beforeAll(async () => {
  h.deps.config.revenuecatWebhookSecret = SECRET;
  parser = createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(PARSED));
    });
  });
  await new Promise<void>((ok) => parser.listen(0, '127.0.0.1', ok));
  h.deps.config.statementParserUrl = `http://127.0.0.1:${(parser.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((ok) => parser.close(() => ok())));
beforeEach(async () => {
  await h.db.execute(
    sql`update app_config set "values" = "values" || ${JSON.stringify({
      'consent.statement_processing.version': DOC_VERSION,
    })}::jsonb`,
  );
});

// ---- members ----

type Member = Awaited<ReturnType<typeof newUser>>;
const key = () => ({ 'idempotency-key': uuid() });
async function member() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  await h.db.insert(schema.coinLedger).values({
    userId: u.id,
    type: 'earn',
    reason: 'support_adjustment',
    coins: 5_000,
    on: today(),
    expiresOn: '2027-12-06',
    createdAt: h.clock.now(),
  });
  return u;
}
/** A route that acts on the caller. */
const mine =
  (
    method: string,
    path: string,
    body?: (u: Member) => unknown,
    headers?: () => Record<string, string>,
  ): Case['ready'] =>
  async () => {
    const u = await member();
    const [b, hd] = [body?.(u), headers?.()];
    return () => u.as(method, path, b, hd);
  };
async function made(u: Member, path: string, body: unknown) {
  const res = await u.as('POST', path, body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.id as string;
}
const TRIP = {
  kind: 'custom',
  tile: 'trip',
  name: 'Goa trip',
  targetPaise: rs(20_000),
  targetDate: '2027-06-06',
};
const RENT = { name: 'Rent', amountPaise: rs(900), dueDay: 20 };
/** A route on one of the caller's goals or bills. */
const onOwn =
  (
    of: '/goals' | '/bills',
    method: string,
    tail: string,
    body?: () => unknown,
    headers?: () => Record<string, string>,
  ): Case['ready'] =>
  async () => {
    const u = await member();
    const id = await made(u, of, of === '/goals' ? TRIP : RENT);
    const [b, hd] = [body?.(), headers?.()];
    return () => u.as(method, `${of}/${id}${tail}`, b, hd);
  };
/** A code sent to a signed-in member for one purpose. */
async function codeFor(u: Member, purpose: string, phone = u.phone) {
  const res = await u.as('POST', '/auth/otp/send', { phone, deviceId: u.deviceId, purpose });
  expect(res.status, JSON.stringify(res.body)).toBe(202);
  return { otpRequestId: res.body.otpRequestId as string, code: h.sender.lastCodeFor(phone)! };
}
async function upload(u: Member) {
  const sent = () => {
    const form = new FormData();
    form.set('file', new Blob(['%PDF-1.7'], { type: 'application/pdf' }), 'march.pdf');
    form.set('consentDocumentVersion', DOC_VERSION);
    return form;
  };
  // The member's own token isn't shown, so sign in again for the multipart call.
  const token = (await h.signIn(u.phone, { deviceId: u.deviceId })).tokens.accessToken;
  const as = async (method: string, path: string, body?: unknown): Promise<Answer> =>
    h.call(method, path, { token, ...(body === undefined ? {} : { body }) });
  const send = async () => {
    const res = await h.app.request('/statements', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'x-forwarded-for': '203.0.113.10, 35.191.0.1' },
      body: sent(),
    });
    return { status: res.status, body: (await res.json()) as { statementId: string } };
  };
  return { as, send };
}

const MEMBER: Record<string, Case> = {
  'POST /metrics/funnel': {
    ready: async () => {
      const body = { step: 'quiz_started', day: today() };
      return () => h.call('POST', '/metrics/funnel', { body });
    },
    first: 204,
    again: 204,
    adds: { funnel_counters: 'an anonymous count: nothing in it says two sends are one' },
  },
  'POST /auth/otp/send': {
    ready: async () => {
      const [phone, device] = [nextPhone(), uuid()];
      return () => h.sendOtp(phone, device);
    },
    first: 202,
    again: 429,
  },
  'POST /auth/otp/verify': {
    ready: async () => {
      const [phone, deviceId] = [nextPhone(), uuid()];
      const sent = await h.sendOtp(phone, deviceId);
      const body = {
        otpRequestId: sent.body.otpRequestId,
        phone,
        code: h.sender.lastCodeFor(phone),
        device: { deviceId, platform: 'android', appVersion: '1.0.0' },
        consents: REQUIRED_CONSENTS,
        ageConfirmed: true,
      };
      return () => h.call('POST', '/auth/otp/verify', { body });
    },
    first: 200,
    again: 410,
  },
  'POST /auth/refresh': {
    ready: async () => {
      const s = await h.signIn(nextPhone());
      const body = { refreshToken: s.tokens.refreshToken, deviceId: s.deviceId };
      return () => h.call('POST', '/auth/refresh', { body });
    },
    first: 200,
    again: 200,
    adds: { sessions: 'inside the 60-second grace each send gets a token that works' },
  },
  'POST /auth/logout': {
    ready: mine('POST', '/auth/logout', () => ({})),
    first: 204,
    again: 401,
    overlap: 204,
  },
  'PATCH /me': { ready: mine('PATCH', '/me', () => ({ name: 'Asha' })), first: 200, again: 200 },
  'POST /me/phone': {
    ready: async () => {
      const u = await member();
      const phone = nextPhone();
      const body = { ...(await codeFor(u, 'phone_change', phone)), phone };
      return () => u.as('POST', '/me/phone', body);
    },
    first: 200,
    again: 400,
    overlap: 410,
  },
  'PUT /me/moments/{moment}': {
    ready: mine('PUT', '/me/moments/analytics_card'),
    first: 204,
    again: 204,
  },
  'PUT /consents/{type}': {
    ready: mine('PUT', '/consents/marketing', () => ({
      status: 'granted',
      documentVersion: DOC_VERSION,
    })),
    first: 200,
    again: 200,
    adds: { consents: 'the ledger keeps every answer the member gives (consents.md §6)' },
  },
  'PUT /devices/push-token': {
    ready: mine('PUT', '/devices/push-token', () => ({ expoPushToken: 'ExponentPushToken[a]' })),
    first: 204,
    again: 204,
  },
  'PUT /notification-prefs': {
    ready: mine('PUT', '/notification-prefs', () => ({
      daily: false,
      dailyTime: '20:00',
      bills: false,
      salaryDay: false,
      checkin: false,
      goalsLevels: false,
      coinsInvites: false,
    })),
    first: 200,
    again: 200,
  },
  'POST /privacy/export': {
    ready: async () => {
      const u = await member();
      const body = await codeFor(u, 'export');
      return () => u.as('POST', '/privacy/export', body);
    },
    first: 202,
    again: 410,
  },
  'POST /privacy/delete': {
    ready: async () => {
      const u = await member();
      const body = { ...(await codeFor(u, 'delete')), confirm: true };
      return () => u.as('POST', '/privacy/delete', body);
    },
    first: 202,
    again: 401,
    overlap: 410,
  },
  'POST /privacy/delete/cancel': {
    ready: async () => {
      const u = await member();
      const body = { ...(await codeFor(u, 'delete')), confirm: true };
      expect((await u.as('POST', '/privacy/delete', body)).status).toBe(202);
      h.clock.advance(31_000);
      await u.renew();
      return () => u.as('POST', '/privacy/delete/cancel');
    },
    first: 200,
    again: 404,
  },
  'POST /web/privacy/delete/otp': {
    ready: async () => {
      const { phone } = await member();
      return () => h.call('POST', '/web/privacy/delete/otp', { body: { phone } });
    },
    first: 202,
    again: 429,
  },
  'POST /web/privacy/delete': {
    ready: async () => {
      const { phone } = await member();
      const sent = await h.call('POST', '/web/privacy/delete/otp', { body: { phone } });
      const body = {
        otpRequestId: sent.body.otpRequestId,
        phone,
        code: h.sender.lastCodeFor(phone),
      };
      return () => h.call('POST', '/web/privacy/delete', { body });
    },
    first: 202,
    again: 410,
  },
  'POST /webhooks/revenuecat': {
    ready: async () => {
      const event = { id: uuid(), type: 'INITIAL_PURCHASE' };
      return () =>
        h.call('POST', '/webhooks/revenuecat', {
          body: { event },
          headers: { authorization: SECRET },
        });
    },
    first: 200,
    again: 200,
  },
  'PUT /profile/financial': {
    ready: mine('PUT', '/profile/financial', () => ({
      answers: answers({ salary: 90_000 }),
      source: 'plan_inputs',
      baseVersion: 1,
    })),
    first: 200,
    again: 409,
  },
  'PUT /tracker/profile': {
    ready: mine('PUT', '/tracker/profile', () => ({ salaryDay: 5 })),
    first: 200,
    again: 200,
  },
  'PUT /tracker/balance': {
    ready: mine('PUT', '/tracker/balance', () => ({ amountPaise: rs(9_000) })),
    first: 200,
    again: 200,
    adds: { balance_updates: 'the history of what the member typed; the balance is the same' },
  },
  'PUT /categories/map': {
    ready: mine('PUT', '/categories/map', () => ({
      remaps: [{ category: 'food', bucket: 'lifestyle' }],
    })),
    first: 200,
    again: 200,
  },
  'POST /entries': {
    ready: async () => {
      const u = await member();
      const event = ev.create(h, expense(h, rs(100)));
      return () => push(h, u, [event]);
    },
    first: 200,
    again: 200,
  },
  'POST /parser/corrections': {
    ready: async () => {
      const u = await member();
      const given = { status: 'granted', documentVersion: DOC_VERSION };
      expect((await u.as('PUT', '/consents/parser_improvement', given)).status).toBe(200);
      const body = { corrections: [{ phrase: 'chai', category: 'food', engineVersion: '1' }] };
      return () => u.as('POST', '/parser/corrections', body);
    },
    first: 202,
    again: 202,
    adds: { parser_corrections: 'kept with no link to the member, so a repeat can’t be told' },
  },
  'POST /goals': {
    ready: mine('POST', '/goals', () => TRIP),
    first: 201,
    again: 201,
    adds: { goals: 'NOT SAFE: the contract has no key; proposal/idempotent-creates adds one' },
  },
  'PATCH /goals/{id}': {
    ready: onOwn('/goals', 'PATCH', '', () => ({ targetPaise: rs(15_000) })),
    first: 200,
    again: 200,
  },
  'DELETE /goals/{id}': { ready: onOwn('/goals', 'DELETE', ''), first: 204, again: 404 },
  'POST /goals/{id}/deposits': {
    ready: onOwn(
      '/goals',
      'POST',
      '/deposits',
      () => ({ direction: 'deposit', amountPaise: rs(6_000), depositDate: today() }),
      key,
    ),
    first: 201,
    again: 201,
  },
  'POST /bills': {
    ready: mine('POST', '/bills', () => RENT),
    first: 201,
    again: 201,
    adds: { bills: 'NOT SAFE: the contract has no key; proposal/idempotent-creates adds one' },
  },
  'PATCH /bills/{id}': {
    ready: onOwn('/bills', 'PATCH', '', () => ({ amountPaise: rs(950) })),
    first: 200,
    again: 200,
  },
  'DELETE /bills/{id}': { ready: onOwn('/bills', 'DELETE', ''), first: 204, again: 404 },
  'POST /bills/{id}/paid': {
    ready: onOwn('/bills', 'POST', '/paid', () => ({}), key),
    first: 200,
    again: 200,
  },
  'POST /bills/{id}/skip': { ready: onOwn('/bills', 'POST', '/skip'), first: 200, again: 409 },
  'POST /statements': {
    ready: async () => (await upload(await member())).send,
    first: 200,
    again: 200,
    // One upload at a time per member (statements/routes.ts): the others are told to try again.
    overlap: 429,
    adds: {
      consents: 'each upload carries its own consent (consents.md §4.5)',
      statements: 'each upload is a new read of the PDF, which is never kept',
    },
  },
  'POST /statements/{id}/apply': {
    ready: async () => {
      const { as, send } = await upload(await member());
      const { statementId } = (await send()).body;
      const bill = {
        key: 'b1',
        name: 'Airtel',
        amountPaise: rs(599),
        dayOfMonth: 12,
        category: 'bills',
      };
      return () => as('POST', `/statements/${statementId}/apply`, { bills: [bill], spends: [] });
    },
    first: 200,
    again: 409,
  },
  'DELETE /statements/{id}/data': {
    ready: async () => {
      const { as, send } = await upload(await member());
      const { statementId } = (await send()).body;
      return () => as('DELETE', `/statements/${statementId}/data`);
    },
    first: 204,
    again: 204,
  },
  'POST /streak/freezes': {
    ready: mine('POST', '/streak/freezes', undefined, key),
    first: 200,
    again: 200,
  },
  'POST /themes/{theme}/purchase': {
    ready: mine('POST', '/themes/sunset/purchase', undefined, key),
    first: 200,
    again: 200,
  },
  'PUT /themes/selected': {
    ready: mine('PUT', '/themes/selected', () => ({ theme: 'classic' })),
    first: 200,
    again: 200,
  },
  'POST /checkins/{id}/complete': {
    ready: async () => {
      const u = await member();
      const now = h.clock.now();
      const [row] = await h.db
        .insert(schema.weeklyCheckins)
        .values({
          userId: u.id,
          weekEnding: today(),
          cards: [],
          availableAt: now,
          availableUntil: new Date(now.getTime() + 7 * 86_400_000),
        })
        .returning();
      return () => u.as('POST', `/checkins/${row!.id}/complete`);
    },
    first: 200,
    again: 409,
  },
};

// ---- staff ----

const asAdmin =
  (
    method: string,
    path: (userId: string) => string,
    body: (u: Member) => unknown,
    headers?: () => Record<string, string>,
  ): Case['ready'] =>
  async () => {
    const [u, admin] = [await member(), await h.addStaff('admin')];
    const [b, hd] = [body(u), headers?.()];
    return () =>
      h.adminCall(method, path(u.id), { as: admin, body: b, ...(hd ? { headers: hd } : {}) });
  };
const SEEN = { audit_log: 'each look or note by staff is its own audit row' };
let items = 0;
const newItem = () => `faq.sample${(items += 1)}`;
/** One content item: version 1 live, version 2 a draft. */
const onContent =
  (tail: string, method: string, body: unknown, versions: 1 | 2): Case['ready'] =>
  async () => {
    const admin = await h.addStaff('admin');
    const item = newItem();
    const call = (m: string, t: string, b: unknown) =>
      h.adminCall(m, `/admin/content/${item}${t}`, { as: admin, body: b });
    for (let v = 1; v <= versions; v += 1) {
      const draft = { locale: 'en', kind: 'faq', body: `Text ${v}`, baseVersion: v - 1 || null };
      expect((await call('PUT', '', draft)).status).toBe(200);
      if (v === 1)
        expect(
          (await call('POST', '/publish', { locale: 'en', version: 1, reason: REASON })).status,
        ).toBe(200);
    }
    return () => call(method, tail, body);
  };
async function privacyRequest() {
  const [row] = await h.db
    .insert(schema.privacyRequests)
    .values({
      userId: (await member()).id,
      kind: 'export',
      status: 'processing',
      dueAt: new Date(h.clock.now().getTime() - 3_600_000),
    })
    .returning();
  return row!.id;
}

const STAFF: Record<string, Case> = {
  // Reads: a search is a POST so that the number stays out of the logs.
  'POST /admin/users/search': {
    ready: asAdmin(
      'POST',
      () => '/admin/users/search',
      (u) => ({ phone: u.phone }),
    ),
    first: 200,
    again: 200,
  },
  'POST /admin/users/{id}/reveal': {
    ready: asAdmin(
      'POST',
      (id) => `/admin/users/${id}/reveal`,
      () => ({ reason: REASON }),
    ),
    first: 200,
    again: 200,
    adds: SEEN,
  },
  'POST /admin/users/{id}/sessions/revoke': {
    ready: asAdmin(
      'POST',
      (id) => `/admin/users/${id}/sessions/revoke`,
      () => ({ reason: REASON }),
    ),
    first: 204,
    again: 204,
    adds: SEEN,
  },
  'POST /admin/users/{id}/otp/unlock': {
    ready: asAdmin(
      'POST',
      (id) => `/admin/users/${id}/otp/unlock`,
      () => ({ reason: REASON }),
    ),
    first: 204,
    again: 204,
    adds: SEEN,
  },
  'POST /admin/users/{id}/consents/{type}/withdraw': {
    ready: asAdmin(
      'POST',
      (id) => `/admin/users/${id}/consents/marketing/withdraw`,
      () => ({ reason: REASON, ticketRef: 'WA-1' }),
    ),
    first: 204,
    again: 204,
    adds: { ...SEEN, consents: 'the ledger keeps every answer (consents.md §6)' },
  },
  'POST /admin/privacy/requests/{id}/retry': {
    ready: async () => {
      const [id, admin] = [await privacyRequest(), await h.addStaff('admin')];
      return () =>
        h.adminCall('POST', `/admin/privacy/requests/${id}/retry`, {
          as: admin,
          body: { reason: REASON },
        });
    },
    first: 200,
    again: 200,
    adds: SEEN,
  },
  'POST /admin/privacy/requests/{id}/notes': {
    ready: async () => {
      const [id, admin] = [await privacyRequest(), await h.addStaff('admin')];
      return () =>
        h.adminCall('POST', `/admin/privacy/requests/${id}/notes`, {
          as: admin,
          body: { note: 'Called the member back.' },
        });
    },
    first: 201,
    again: 201,
    adds: SEEN,
  },
  'POST /admin/coins/adjust': {
    ready: asAdmin(
      'POST',
      () => '/admin/coins/adjust',
      (u) => ({ userId: u.id, coins: 40, reasonCode: 'goodwill', reason: REASON }),
      key,
    ),
    first: 200,
    again: 200,
  },
  'POST /admin/referrals/{id}/decision': {
    ready: async () => {
      const [referrer, friend, admin] = [await member(), await member(), await h.addStaff('admin')];
      const [row] = await h.db
        .insert(schema.referrals)
        .values({
          referrerId: referrer.id,
          friendId: friend.id,
          attribution: 'typed',
          status: 'pending_review',
          flags: [],
          createdAt: h.clock.now(),
        })
        .returning();
      return () =>
        h.adminCall('POST', `/admin/referrals/${row!.id}/decision`, {
          as: admin,
          body: { decision: 'approve', reason: REASON },
        });
    },
    first: 200,
    again: 409,
  },
  'PUT /admin/config': {
    ready: async () => {
      const admin = await h.addStaff('admin');
      const { body: cfg } = await h.adminCall('GET', '/admin/config', { as: admin });
      const body = {
        baseVersion: cfg.version,
        flags: { ...cfg.flags, plusEnabled: !cfg.flags.plusEnabled },
        values: cfg.values,
        minSupportedAppVersion: cfg.minSupportedAppVersion,
        reason: REASON,
      };
      return () => h.adminCall('PUT', '/admin/config', { as: admin, body });
    },
    first: 200,
    again: 409,
  },
  'PUT /admin/content/{key}': {
    ready: onContent('', 'PUT', { locale: 'en', kind: 'faq', body: 'Text 2', baseVersion: 1 }, 1),
    first: 200,
    again: 409,
  },
  'POST /admin/content/{key}/publish': {
    ready: onContent('/publish', 'POST', { locale: 'en', version: 2, reason: REASON }, 2),
    first: 200,
    again: 409,
  },
  'POST /admin/content/{key}/rollback': {
    ready: async () => {
      const admin = await h.addStaff('admin');
      const item = newItem();
      const call = (m: string, t: string, body: unknown) =>
        h.adminCall(m, `/admin/content/${item}${t}`, { as: admin, body });
      for (const v of [1, 2]) {
        await call('PUT', '', {
          locale: 'en',
          kind: 'faq',
          body: `T${v}`,
          baseVersion: v - 1 || null,
        });
        await call('POST', '/publish', { locale: 'en', version: v, reason: REASON });
      }
      return () => call('POST', '/rollback', { locale: 'en', toVersion: 1, reason: REASON });
    },
    first: 200,
    again: 409,
  },
  'POST /admin/staff': {
    ready: asAdmin(
      'POST',
      () => '/admin/staff',
      () => ({ email: `${uuid()}@example.com`, role: 'viewer', reason: REASON }),
    ),
    first: 201,
    again: 409,
  },
  'PATCH /admin/staff/{id}': {
    ready: async () => {
      const [admin, other] = [await h.addStaff('admin'), await h.addStaff('viewer')];
      return () =>
        h.adminCall('PATCH', `/admin/staff/${other.id}`, {
          as: admin,
          body: { role: 'support', reason: REASON },
        });
    },
    first: 200,
    again: 200,
    adds: SEEN,
  },
};

// ---- the matrix ----

/** Counters that limit how often a caller may ask: they count sends, so they always grow. */
const NOT_COMPARED = new Set(['rate_limits']);
type Tables = Record<string, string[]>;
/** Every row of every table, without its times: a repeat may move `updated_at`. */
async function database(): Promise<Tables> {
  const { rows: names } = await h.pool.query<{ t: string }>(
    `select tablename as t from pg_tables where schemaname = 'public' order by 1`,
  );
  const out: Tables = {};
  for (const { t } of names) {
    if (NOT_COMPARED.has(t)) continue;
    const { rows } = await h.pool.query<{ r: Record<string, unknown> }>(
      `select to_jsonb(x) as r from "${t}" x`,
    );
    out[t] = rows
      .map(({ r }) =>
        JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => !/_at$|^at$/.test(k)))),
      )
      .sort();
  }
  return out;
}
const without = (db: Tables, adds: Case['adds'] = {}) =>
  Object.fromEntries(Object.entries(db).filter(([t]) => !(t in adds)));
/** Rows added per table. */
const grown = (from: Tables, to: Tables) =>
  Object.fromEntries(
    Object.keys(to)
      .map((t) => [t, to[t]!.length - from[t]!.length] as const)
      .filter(([, n]) => n !== 0),
  );

const writes = ([...appRoutes, ...adminRoutes] as readonly RouteConfig[])
  .filter((r) => r.method !== 'get')
  .map((r) => `${r.method.toUpperCase()} ${r.path}`);
const CASES = { ...MEMBER, ...STAFF };

it('every write route has a case here', () => {
  expect(Object.keys(CASES).sort()).toEqual([...writes].sort());
});

describe('a write sent again', () => {
  it.each(Object.entries(CASES))('%s: twice in a row does what one does', async (_, c) => {
    const send = await c.ready();
    const first = await send();
    expect(first.status, JSON.stringify(first.body)).toBe(c.first);
    const once = await database();
    h.clock.advance(1_000);
    const again = await send();
    expect(again.status, JSON.stringify(again.body)).toBe(c.again);
    expect(without(await database(), c.adds)).toEqual(without(once, c.adds));
  });

  it.each(Object.entries(CASES))('%s: 4 at the same moment do what one does', async (_, c) => {
    const alone = await c.ready();
    const before = await database();
    await alone();
    const one = grown(before, await database());

    const send = await c.ready();
    const start = await database();
    const answers = await Promise.all([send(), send(), send(), send()]);
    const statuses = answers.map((a) => a.status);
    const said = JSON.stringify(answers);
    expect(statuses, said).toContain(c.first);
    if (c.first !== c.again && c.overlap !== c.first) {
      expect(
        statuses.filter((x) => x === c.first),
        said,
      ).toHaveLength(1);
    }
    const allowed = [c.first, c.again, c.overlap];
    expect(
      statuses.filter((x) => !allowed.includes(x)),
      said,
    ).toEqual([]);
    expect(without(grown(start, await database()) as never, c.adds)).toEqual(
      without(one as never, c.adds),
    );
  });
});
