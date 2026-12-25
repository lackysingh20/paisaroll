import type { RouteConfig } from '@hono/zod-openapi';
import { appRoutes, ErrorCode, ErrorResponse } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq, sql } from 'drizzle-orm';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { honoPath } from '../../src/core/router';
import { DOC_VERSION, REQUIRED_CONSENTS, useHarness, uuid } from '../support/harness';
import { ev, expense, newUser, push, rs, setUpTracker, takeQuiz } from './domain/helpers';

/**
 * Every documented failure of every app route answers in the contract's ErrorResponse shape, with a
 * code from its ErrorCode list and a status the route declares (api.md §4). The table below must
 * hold exactly the failures the contract declares, so a route added later fails here until its
 * failures are called too.
 */
const h = useHarness();
type Res = Awaited<ReturnType<typeof h.call>>;
const routes = appRoutes as readonly RouteConfig[];
const byId = (id: string) => routes.find((r) => r.operationId === id)!;
const failuresOf = (r: RouteConfig) =>
  Object.keys(r.responses)
    .map(Number)
    .filter((s) => s >= 400);

function expectError(res: Res, route: RouteConfig, status: number, code?: string) {
  expect(res.status).toBe(status);
  expect(failuresOf(route), 'a status the route declares').toContain(status);
  expect(res.headers.get('content-type')).toMatch(/^application\/json/);
  // Equal after parsing: nothing beyond the contract's fields was sent.
  expect(ErrorResponse.parse(res.body)).toEqual(res.body);
  const { error } = res.body;
  expect(ErrorCode.options).toContain(error.code);
  if (code) expect(error.code).toBe(code);
  expect(error.message).toMatch(/\S/);
  expect(error.requestId).toBe(res.headers.get('x-request-id'));
  const wait = res.headers.get('retry-after');
  expect(error.retryAfterSeconds ?? null).toBe(wait === null ? null : Number(wait));
  if (status === 423 || status === 429) expect(error.retryAfterSeconds).toBeGreaterThan(0);
}

// ---- the answer of the statement parser, when a case needs one ----
let parser: Server;
let parserSays = { status: 500, body: {} as unknown };
beforeAll(async () => {
  parser = createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.writeHead(parserSays.status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(parserSays.body));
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

// ---- people ----
const PHONE = '+919876543210';
const OTHER = '+919811111111';
const NOBODY = uuid();

async function member() {
  const me = await h.signIn(PHONE);
  const as = (method: string, path: string, body?: unknown, headers?: Record<string, string>) =>
    h.call(method, path, {
      token: me.tokens.accessToken,
      ...(body === undefined ? {} : { body }),
      ...(headers ? { headers } : {}),
    });
  const code = async (purpose: string, phone = PHONE) => {
    h.clock.advance(31_000);
    const sent = await h.sendOtp(phone, me.deviceId, { purpose }, me.tokens.accessToken);
    expect(sent.status).toBe(202);
    return { otpRequestId: sent.body.otpRequestId as string, code: h.sender.lastCodeFor(phone)! };
  };
  return { ...me, as, code };
}

async function tracked() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u); // +50 coins
  return u;
}

const wrong = (code: string) => (code === '000000' ? '000001' : '000000');
const key = (k: string = uuid()) => ({ 'idempotency-key': k });
const later = () => h.clock.advance(6 * 60_000); // past an OTP's 5 minutes

/** The same wrong code until the number locks: the third answer is the 423. */
async function lockedBy(send: () => Promise<Res>) {
  let res = await send();
  for (let i = 0; i < 2; i += 1) res = await send();
  return res;
}

/** Repeats a call past its limit. */
async function past(limit: number, send: (i: number) => Promise<Res>) {
  let res = await send(0);
  for (let i = 1; i <= limit && res.status !== 429; i += 1) res = await send(i);
  return res;
}

const verify = (otpRequestId: string, code: string, deviceId: string) =>
  h.call('POST', '/auth/otp/verify', {
    body: {
      otpRequestId,
      phone: PHONE,
      code,
      device: { deviceId, platform: 'android', appVersion: '1.0.0' },
      consents: [],
    },
  });

const webDelete = (otpRequestId: string, code: string) =>
  h.call('POST', '/web/privacy/delete', { body: { phone: PHONE, otpRequestId, code } });
async function webCode() {
  await h.signIn(PHONE);
  const sent = await h.call('POST', '/web/privacy/delete/otp', { body: { phone: PHONE } });
  expect(sent.status).toBe(202);
  return {
    otpRequestId: sent.body.otpRequestId as string,
    code: h.sender.lastCodeFor(PHONE)!,
  };
}

const customGoal = {
  kind: 'custom',
  tile: 'trip',
  name: 'Goa trip',
  targetPaise: rs(20_000),
  targetDate: '2027-06-06',
};
type Tracked = Awaited<ReturnType<typeof tracked>>;
async function goalOf(u: Tracked) {
  return (await u.as('POST', '/goals', customGoal)).body.id as string;
}
async function billOf(u: Tracked) {
  const bill = { name: 'Rent', amountPaise: rs(15_000), dueDay: 10, category: 'rent' };
  return (await u.as('POST', '/bills', bill)).body.id as string;
}
const deposit = (u: Tracked, id: string, rupees: number, date: string, direction = 'deposit') =>
  u.as(
    'POST',
    `/goals/${id}/deposits`,
    { direction, amountPaise: rs(rupees), depositDate: date },
    key(),
  );

async function upload(token: string, bytes = 2_000): Promise<Res> {
  const form = new FormData();
  const pdf = new Uint8Array(bytes);
  pdf.set(new TextEncoder().encode('%PDF-1.7'));
  form.set('file', new Blob([pdf], { type: 'application/pdf' }), 'statement.pdf');
  form.set('consentDocumentVersion', DOC_VERSION);
  const res = await h.app.request('/statements', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'x-forwarded-for': '203.0.113.10, 35.191.0.1' },
    body: form,
  });
  return { status: res.status, headers: res.headers, body: await res.json() };
}

/** One of the member's rows, for the failures that need one in a given state. */
async function statementOf(userId: string) {
  const [grant] = await h.db
    .select()
    .from(schema.consents)
    .where(eq(schema.consents.userId, userId));
  const [row] = await h.db
    .insert(schema.statements)
    .values({
      userId,
      consentId: grant!.id,
      status: 'applied',
      uploadedAt: h.clock.now(),
      appliedAt: h.clock.now(),
    })
    .returning();
  return row!.id;
}

const noConfig = () => h.db.delete(schema.appConfig);

/** Route and status → the call that gets it, and its code. 400, 401 and 403 are below. */
const CASES: Record<string, { code: string; call: () => Promise<Res> }> = {
  'getConfig 503': {
    code: 'config_unavailable',
    call: async () => {
      await noConfig();
      return h.call('GET', '/config');
    },
  },
  'countFunnelStep 429': {
    code: 'rate_limited',
    call: () =>
      past(300, () =>
        h.call('POST', '/metrics/funnel', { body: { step: 'quiz_started', day: '2026-12-06' } }),
      ),
  },
  'sendOtp 423': {
    code: 'otp_locked',
    call: async () => {
      const deviceId = uuid();
      const sent = await h.sendOtp(PHONE, deviceId);
      const code = wrong(h.sender.lastCodeFor(PHONE)!);
      await lockedBy(() => verify(sent.body.otpRequestId, code, deviceId));
      return h.sendOtp(PHONE, deviceId);
    },
  },
  'sendOtp 429': {
    code: 'otp_resend_too_soon',
    call: async () => {
      await h.sendOtp(PHONE, uuid());
      return h.sendOtp(PHONE, uuid());
    },
  },
  'sendOtp 503': {
    code: 'otp_send_failed',
    call: async () => {
      const send = h.sender.send;
      h.sender.send = () => Promise.reject(new Error('provider down'));
      try {
        return await h.sendOtp(PHONE, uuid());
      } finally {
        h.sender.send = send;
      }
    },
  },
  'verifyOtp 410': { code: 'otp_expired', call: () => verify(uuid(), '123456', uuid()) },
  'verifyOtp 423': {
    code: 'otp_locked',
    call: async () => {
      const deviceId = uuid();
      const sent = await h.sendOtp(PHONE, deviceId);
      const code = wrong(h.sender.lastCodeFor(PHONE)!);
      return lockedBy(() => verify(sent.body.otpRequestId, code, deviceId));
    },
  },
  'verifyOtp 429': {
    code: 'rate_limited',
    call: () => {
      const deviceId = uuid();
      return past(10, () => verify(uuid(), '123456', deviceId));
    },
  },
  'verifyOtp 503': {
    code: 'config_unavailable',
    call: async () => {
      const deviceId = uuid();
      const sent = await h.sendOtp(PHONE, deviceId);
      await noConfig();
      return h.call('POST', '/auth/otp/verify', {
        body: {
          otpRequestId: sent.body.otpRequestId,
          phone: PHONE,
          code: h.sender.lastCodeFor(PHONE)!,
          device: { deviceId, platform: 'android', appVersion: '1.0.0' },
          consents: REQUIRED_CONSENTS,
          ageConfirmed: true,
        },
      });
    },
  },
  'refreshTokens 429': {
    code: 'rate_limited',
    call: () => {
      const deviceId = uuid();
      return past(20, () =>
        h.call('POST', '/auth/refresh', { body: { refreshToken: 'x'.repeat(43), deviceId } }),
      );
    },
  },
  'changePhone 409': {
    code: 'phone_in_use',
    call: async () => {
      await h.signIn(OTHER);
      const me = await member();
      const proof = await me.code('phone_change', OTHER);
      return me.as('POST', '/me/phone', { ...proof, phone: OTHER });
    },
  },
  'changePhone 410': {
    code: 'otp_expired',
    call: async () => {
      const me = await member();
      const proof = await me.code('phone_change', OTHER);
      later();
      return me.as('POST', '/me/phone', { ...proof, phone: OTHER });
    },
  },
  'changePhone 423': {
    code: 'otp_locked',
    call: async () => {
      const me = await member();
      const proof = await me.code('phone_change', OTHER);
      const body = { ...proof, code: wrong(proof.code), phone: OTHER };
      return lockedBy(() => me.as('POST', '/me/phone', body));
    },
  },
  'setConsent 409': {
    code: 'consent_version_outdated',
    call: async () =>
      (await member()).as('PUT', '/consents/marketing', {
        status: 'granted',
        documentVersion: '2020-01-01',
      }),
  },
  'setConsent 503': {
    code: 'config_unavailable',
    call: async () => {
      const me = await member();
      await noConfig();
      const body = { status: 'granted', documentVersion: DOC_VERSION };
      return me.as('PUT', '/consents/marketing', body);
    },
  },
  ...Object.fromEntries(
    (['export', 'delete'] as const).flatMap((what) => {
      const route = what === 'export' ? 'requestExport' : 'requestDeletion';
      return [
        [
          `${route} 410`,
          {
            code: 'otp_expired',
            call: async () => {
              const me = await member();
              const proof = await me.code(what);
              later();
              return me.as('POST', `/privacy/${what}`, proof);
            },
          },
        ],
        [
          `${route} 423`,
          {
            code: 'otp_locked',
            call: async () => {
              const me = await member();
              const proof = await me.code(what);
              const body = { ...proof, code: wrong(proof.code) };
              return lockedBy(() => me.as('POST', `/privacy/${what}`, body));
            },
          },
        ],
      ];
    }),
  ),
  'sendWebDeletionOtp 423': {
    code: 'otp_locked',
    call: async () => {
      const { otpRequestId, code } = await webCode();
      await lockedBy(() => webDelete(otpRequestId, wrong(code)));
      return h.call('POST', '/web/privacy/delete/otp', { body: { phone: PHONE } });
    },
  },
  'sendWebDeletionOtp 429': {
    code: 'otp_resend_too_soon',
    call: async () => {
      await webCode();
      return h.call('POST', '/web/privacy/delete/otp', { body: { phone: PHONE } });
    },
  },
  'requestWebDeletion 410': { code: 'otp_expired', call: () => webDelete(uuid(), '123456') },
  'requestWebDeletion 423': {
    code: 'otp_locked',
    call: async () => {
      const { otpRequestId, code } = await webCode();
      return lockedBy(() => webDelete(otpRequestId, wrong(code)));
    },
  },
  'requestWebDeletion 429': {
    code: 'rate_limited',
    call: () => past(100, () => webDelete(uuid(), '123456')),
  },
  'getExport 404': {
    code: 'not_found',
    call: async () => (await member()).as('GET', `/privacy/export/${NOBODY}`),
  },
  'cancelDeletion 404': {
    code: 'not_found',
    call: async () => (await member()).as('POST', '/privacy/delete/cancel'),
  },
  'getFinancialProfile 404': {
    code: 'quiz_not_taken',
    call: async () => (await member()).as('GET', '/profile/financial'),
  },
  'saveFinancialProfile 409': {
    code: 'version_conflict',
    call: async () => {
      const u = await newUser(h);
      await takeQuiz(u);
      await takeQuiz(u, {}, 1);
      return takeQuiz(u, {}, 1);
    },
  },
  'saveFinancialProfile 422': {
    code: 'under_18',
    call: async () => takeQuiz(await newUser(h), { age: 17 }),
  },
  'getAssessment 404': {
    code: 'quiz_not_taken',
    call: async () => (await member()).as('GET', '/assessment'),
  },
  'getCurrentPlan 404': {
    code: 'quiz_not_taken',
    call: async () => (await member()).as('GET', '/plan/current'),
  },
  ...Object.fromEntries(
    (
      [
        ['getTrackerProfile', '/tracker/profile'],
        ['getTrackerSummary', '/tracker/summary'],
        ['listCycles', '/cycles'],
        ['listCycleEntries', '/cycles/2026-12-01/entries'],
        ['getInsightsSummary', '/insights/summary'],
        ['getDayMap', '/insights/daymap'],
        ['getBucketYear', '/insights/year'],
        ['getReportCard', '/insights/report-card'],
        ['getMonthlyRead', '/insights/monthly-read'],
      ] as const
    ).map(([id, path]) => [
      `${id} 404`,
      { code: 'tracker_not_set_up', call: async () => (await member()).as('GET', path) },
    ]),
  ),
  'updateBalance 404': {
    code: 'tracker_not_set_up',
    call: async () => (await member()).as('PUT', '/tracker/balance', { amountPaise: rs(100) }),
  },
  'pushEntries 413': {
    code: 'batch_too_large',
    call: async () => {
      const u = await tracked();
      const events = Array.from({ length: 101 }, () => ev.create(h, expense(h, rs(1))));
      return push(h, u, events);
    },
  },
  'pushEntries 429': {
    code: 'rate_limited',
    call: async () => {
      const u = await tracked();
      return past(500, () => push(h, u, [ev.noSpend(h)]));
    },
  },
  'pullEntries 410': {
    code: 'cursor_expired',
    call: async () => {
      const u = await tracked();
      const first = await u.as('GET', '/entries');
      h.clock.advance(120 * 86_400_000);
      await u.renew();
      return u.as('GET', `/entries?cursor=${encodeURIComponent(first.body.nextCursor)}`);
    },
  },
  'createGoal 404': {
    code: 'quiz_not_taken',
    call: async () => (await member()).as('POST', '/goals', { kind: 'emergency' }),
  },
  'createGoal 409': {
    code: 'goal_limit_reached',
    call: async () => {
      const u = await tracked();
      for (let i = 0; i < 5; i += 1) await goalOf(u);
      return u.as('POST', '/goals', customGoal);
    },
  },
  'updateGoal 404': {
    code: 'not_found',
    call: async () => (await tracked()).as('PATCH', `/goals/${NOBODY}`, { name: 'Trip' }),
  },
  'updateGoal 409': {
    code: 'goal_not_active',
    call: async () => {
      const u = await tracked();
      const id = await goalOf(u);
      await deposit(u, id, 20_000, '2026-12-06');
      return u.as('PATCH', `/goals/${id}`, { name: 'Trip' });
    },
  },
  'deleteGoal 404': {
    code: 'not_found',
    call: async () => (await tracked()).as('DELETE', `/goals/${NOBODY}`),
  },
  'listGoalDeposits 404': {
    code: 'not_found',
    call: async () => (await tracked()).as('GET', `/goals/${NOBODY}/deposits`),
  },
  'createGoalDeposit 404': {
    code: 'not_found',
    call: async () => deposit(await tracked(), NOBODY, 10, '2026-12-06'),
  },
  'createGoalDeposit 409': {
    code: 'cycle_closed',
    call: async () => {
      const u = await tracked();
      return deposit(u, await goalOf(u), 10, '2026-10-31');
    },
  },
  'createGoalDeposit 422': {
    code: 'withdrawal_exceeds_saved',
    call: async () => {
      const u = await tracked();
      return deposit(u, await goalOf(u), 10, '2026-12-06', 'withdrawal');
    },
  },
  'createBill 409': {
    code: 'idempotency_key_reused',
    call: async () => {
      const u = await tracked();
      const bill = { name: 'Rent', amountPaise: 1_200_000, dueDay: 5 };
      const key = { 'idempotency-key': uuid() };
      await u.as('POST', '/bills', bill, key);
      return u.as('POST', '/bills', { ...bill, dueDay: 6 }, key);
    },
  },
  'updateBill 404': {
    code: 'not_found',
    call: async () => (await tracked()).as('PATCH', `/bills/${NOBODY}`, { name: 'Rent' }),
  },
  'deleteBill 404': {
    code: 'not_found',
    call: async () => (await tracked()).as('DELETE', `/bills/${NOBODY}`),
  },
  'markBillPaid 404': {
    code: 'not_found',
    call: async () => (await tracked()).as('POST', `/bills/${NOBODY}/paid`, {}, key()),
  },
  'markBillPaid 409': {
    code: 'bill_already_settled',
    call: async () => {
      const u = await tracked();
      const id = await billOf(u);
      await u.as('POST', `/bills/${id}/paid`, {}, key());
      return u.as('POST', `/bills/${id}/paid`, {}, key());
    },
  },
  'skipBill 404': {
    code: 'not_found',
    call: async () => (await tracked()).as('POST', `/bills/${NOBODY}/skip`),
  },
  'skipBill 409': {
    code: 'bill_already_settled',
    call: async () => {
      const u = await tracked();
      const id = await billOf(u);
      await u.as('POST', `/bills/${id}/paid`, {}, key());
      return u.as('POST', `/bills/${id}/skip`);
    },
  },
  'uploadStatement 413': {
    code: 'statement_too_large',
    call: async () => upload((await member()).tokens.accessToken, 10 * 1024 * 1024 + 1),
  },
  'uploadStatement 422': {
    code: 'statement_password_required',
    call: async () => {
      parserSays = { status: 401, body: { code: 'password_required', message: 'It has one.' } };
      return upload((await member()).tokens.accessToken);
    },
  },
  'uploadStatement 429': {
    code: 'rate_limited',
    call: async () => {
      parserSays = { status: 401, body: { code: 'password_required', message: 'It has one.' } };
      const { accessToken } = (await member()).tokens;
      return past(5, () => upload(accessToken));
    },
  },
  'uploadStatement 503': {
    code: 'statement_parser_unavailable',
    call: async () => {
      parserSays = { status: 500, body: { code: 'internal_error', message: 'x' } };
      return upload((await member()).tokens.accessToken);
    },
  },
  'applyStatement 404': {
    code: 'not_found',
    call: async () =>
      (await tracked()).as('POST', `/statements/${NOBODY}/apply`, { bills: [], spends: [] }),
  },
  'applyStatement 409': {
    code: 'statement_already_applied',
    call: async () => {
      const u = await tracked();
      const id = await statementOf(u.id);
      return u.as('POST', `/statements/${id}/apply`, { bills: [], spends: [] });
    },
  },
  'deleteStatementData 404': {
    code: 'not_found',
    call: async () => (await tracked()).as('DELETE', `/statements/${NOBODY}/data`),
  },
  'buyStreakFreeze 409': {
    code: 'insufficient_coins',
    call: async () => (await member()).as('POST', '/streak/freezes', undefined, key()),
  },
  'buyTheme 409': {
    code: 'insufficient_coins',
    call: async () => (await member()).as('POST', '/themes/sunset/purchase', undefined, key()),
  },
  'selectTheme 409': {
    code: 'theme_not_owned',
    call: async () => (await member()).as('PUT', '/themes/selected', { theme: 'sunset' }),
  },
  'completeCheckin 404': {
    code: 'not_found',
    call: async () => (await tracked()).as('POST', `/checkins/${NOBODY}/complete`),
  },
  'completeCheckin 409': {
    code: 'checkin_already_completed',
    call: async () => {
      const u = await tracked();
      const now = h.clock.now().getTime();
      const [checkin] = await h.db
        .insert(schema.weeklyCheckins)
        .values({
          userId: u.id,
          weekEnding: '2026-12-06',
          cards: [],
          availableAt: new Date(now - 1_000),
          availableUntil: new Date(now + 86_400_000),
        })
        .returning();
      await u.as('POST', `/checkins/${checkin!.id}/complete`);
      return u.as('POST', `/checkins/${checkin!.id}/complete`);
    },
  },
};

/** Declared by the contract, never answered by the api today. Listed so that a change shows. */
// Orchestrator item 2 (contract change): the contract no longer declares the statuses the api never
// sent (buyStreakFreeze, buyTheme and saveTrackerProfile 422; pushEntries 410; requestDeletion 429;
// requestExport 409 and 429; sendWebDeletionOtp 503, hidden on purpose so it can't say whether a
// number has an account). One stays, sent by the platform rather than the api.
const NEVER_ANSWERED: Record<string, string> = {
  'pushEntries 503': 'the platform when overloaded, not the api (offline-sync §11)',
};

const id = (r: RouteConfig) => r.operationId!;
const pathOf = (r: RouteConfig, param: string) =>
  honoPath(r.path)
    .replace(':type', 'marketing')
    .replace(':moment', 'analytics_card')
    .replace(':theme', 'sunset')
    .replace(':start', '2026-12-01')
    .replace(/:\w+/g, param);
const having = (status: number) =>
  routes.filter((r) => failuresOf(r).includes(status)).map((r) => [id(r), r] as const);

describe('every documented failure uses the contract’s error shape', () => {
  it('the cases below are exactly the failures the contract declares', () => {
    const declared = routes.flatMap((r) =>
      failuresOf(r)
        .filter((s) => ![400, 401, 403].includes(s))
        .map((s) => `${id(r)} ${s}`),
    );
    expect([...Object.keys(CASES), ...Object.keys(NEVER_ANSWERED)].sort()).toEqual(declared.sort());
  });

  it.each(Object.entries(CASES))('%s', async (name, { code, call }) => {
    const [route, status] = name.split(' ');
    expectError(await call(), byId(route!), Number(status), code);
  });

  it('400 for a request the contract does not allow, on every route that declares it', async () => {
    const me = await member();
    // These two read no body, so the only one they refuse is one over the size limit.
    const tooLarge = { note: 'x'.repeat(256 * 1024) };
    const ignoresBody = ['logout', 'cancelDeletion'];
    for (const [name, r] of having(400)) {
      const method = r.method.toUpperCase();
      const path = honoPath(r.path).replace(/:\w+/g, 'not-valid');
      const res = await h.call(method, `${path}?limit=999&cycle=x&cursor=%25`, {
        token: me.tokens.accessToken,
        ...(method === 'GET' ? {} : { body: ignoresBody.includes(name) ? tooLarge : [] }),
      });
      expect(res.status, name).toBe(400);
      expectError(res, r, 400);
    }
  });

  it('401 without a token, on every route that declares it', async () => {
    const other: Record<string, () => Promise<Res>> = {
      refreshTokens: () =>
        h.call('POST', '/auth/refresh', {
          body: { refreshToken: 'x'.repeat(43), deviceId: uuid() },
        }),
      revenuecatWebhook: () =>
        h.call('POST', '/webhooks/revenuecat', {
          body: { event: { id: 'e1', type: 'TEST', app_user_id: 'x' } },
          headers: { authorization: 'Bearer nope' },
        }),
      sendOtp: () => h.sendOtp(PHONE, uuid(), { purpose: 'export' }),
    };
    for (const [name, r] of having(401)) {
      const method = r.method.toUpperCase();
      const res = await (other[name]?.() ??
        h.call(method, pathOf(r, uuid()), method === 'GET' ? {} : { body: {} }));
      expect(res.status, name).toBe(401);
      expectError(res, r, 401);
    }
  });

  it('403 while the account waits for deletion, on every route that declares it', async () => {
    const me = await member();
    await h.db
      .update(schema.users)
      .set({ status: 'deletion_scheduled' })
      .where(eq(schema.users.id, me.user.id));
    for (const [name, r] of having(403)) {
      const method = r.method.toUpperCase();
      const res =
        name === 'sendOtp'
          ? await h.sendOtp(PHONE, me.deviceId, { purpose: 'export' }, me.tokens.accessToken)
          : await h.call(method, pathOf(r, uuid()), {
              token: me.tokens.accessToken,
              ...(method === 'GET' ? {} : { body: {} }),
            });
      expect(res.status, name).toBe(403);
      expectError(res, r, 403, 'deletion_scheduled');
    }
  });

  it('an unknown path is 404 and malformed JSON is 400, in the same shape', async () => {
    const lost = await h.call('GET', '/no-such-route');
    expect(lost.status).toBe(404);
    expect(ErrorResponse.parse(lost.body)).toEqual(lost.body);
    const res = await h.app.request('/auth/otp/send', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"phone":',
    });
    const broken = { status: res.status, headers: res.headers, body: await res.json() };
    expectError(broken, byId('sendOtp'), 400, 'invalid_request');
  });
});
