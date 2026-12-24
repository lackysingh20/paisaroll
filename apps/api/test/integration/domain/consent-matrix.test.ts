import { schema } from '@paisaroll/db';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import type { TestSmsSender } from '../../../src/core/sms';
import { dispatchDue, scheduleNotification } from '../../../src/modules/notifications';
import { TestPushSender } from '../../../src/modules/notifications/push';
import { eraseWithdrawnAnalytics } from '../../../src/modules/privacy';
import { useAdminHarness } from '../../support/admin-harness';
import { testJobsConfig } from '../../support/config';
import { DOC_VERSION, REQUIRED_CONSENTS } from '../../support/harness';
import { ev, expense, nextPhone, push as sync, rs, setUpTracker, takeQuiz } from './helpers';

/**
 * Withdrawing one consent stops what consents.md §2 and §7 say it stops, and nothing else. A member
 * with every consent on takes one back, and then everything the server does for them is tried.
 *
 * Kept elsewhere: when the reminders answer is read (notification-consent.test.ts), the PostHog job
 * (privacy-analytics-withdrawal.test.ts), and the app's own stop, `optOut()` (the app's
 * TelemetryProvider.test.tsx).
 */
const h = useAdminHarness();
const TYPES = schema.consentType.enumValues;
type Type = (typeof TYPES)[number];
const OPTIONAL = ['reminders', 'analytics', 'parser_improvement', 'marketing'] as const;

/** Everything that rests on a consent, as the server does it. */
type Processing =
  | 'login code by SMS'
  | 'reminder push'
  | 'service push'
  | 'corrections saved'
  | 'analytics data kept'
  | 'statement data kept'
  | 'syncing entries';
const ALL: Processing[] = [
  'login code by SMS',
  'reminder push',
  'service push',
  'corrections saved',
  'analytics data kept',
  'statement data kept',
  'syncing entries',
];

type Row =
  /** What stops when the member, or support for them, takes it back. */
  | { stops: Processing[] }
  /** Can't be taken back on its own: the refusal, and where the member goes instead. */
  | { refused: string };

const MATRIX: Record<Type, Row> = {
  terms_privacy: { refused: 'ends with the account: "what ends instead", below' },
  // Consents §2 and §4.9 disagree on this one, and it is with the owner
  // (docs/qa/conformance/consent-privacy.md, question 3). Today the api records it and stops nothing.
  account_updates: { stops: [] },
  reminders: { stops: ['reminder push'] },
  analytics: { stops: ['analytics data kept'] },
  parser_improvement: { stops: ['corrections saved'] },
  // Nothing sends product news yet (consents §4.6), so there is nothing to stop.
  marketing: { stops: [] },
  statement_processing: { refused: 'one consent per upload: "one statement", below' },
  credit_bureau: { refused: 'Phase 2' },
  lender_sharing: { refused: 'Phase 2' },
};

// ---- a statement parser that always finds one bill ----

let server: Server;
beforeAll(async () => {
  const month = { amount_paise: rs(500), percent: 100, category: 'bills' };
  const answer = JSON.stringify({
    bank: 'HDFC',
    period: { from: '2026-06-05', to: '2026-12-04' },
    months_covered: 6,
    transactions: [],
    salary: null,
    bills: [
      { key: 'b1', name: 'Airtel', amount_paise: rs(599), day_of_month: 12, category: 'bills' },
    ],
    pattern: {
      average_monthly_debit_paise: rs(500),
      monthly_totals: [{ month: '2026-11', debit_paise: rs(500), partial: false }],
      average_by_category: [{ category: 'bills', amount_paise: rs(500) }],
      top_categories: [month],
    },
    closing_balance_paise: null,
    warnings: [],
  });
  server = createServer((req, res) => {
    req.resume().on('end', () => {
      res.writeHead(200, { 'content-type': 'application/json' }).end(answer);
    });
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  h.deps.config.statementParserUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((ok) => server.close(() => ok())));

let push: TestPushSender;
beforeEach(async () => {
  push = new TestPushSender('test');
  await h.db.execute(
    sql`update app_config set "values" = "values" || ${JSON.stringify({
      'consent.statement_processing.version': DOC_VERSION,
    })}::jsonb`,
  );
});

// ---- a member with every consent on ----

async function member() {
  const phone = nextPhone();
  const s = await h.signIn(phone, {
    consents: [...REQUIRED_CONSENTS, { type: 'marketing', documentVersion: DOC_VERSION }],
  });
  const token = s.tokens.accessToken;
  const as = (method: string, path: string, body?: unknown) =>
    h.call(method, path, { token, ...(body === undefined ? {} : { body }) });
  const consent = (type: Type, status: 'granted' | 'withdrawn') => {
    h.clock.advance(1_000);
    return as('PUT', `/consents/${type}`, { status, documentVersion: DOC_VERSION });
  };
  const upload = async () => {
    const form = new FormData();
    form.set('file', new Blob(['%PDF-1.7'], { type: 'application/pdf' }), 'statement.pdf');
    form.set('consentDocumentVersion', DOC_VERSION);
    const res = await h.app.request('/statements', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'x-forwarded-for': '203.0.113.10, 35.191.0.1' },
      body: form,
    });
    expect(res.status).toBe(200);
    const { statementId, found } = (await res.json()) as {
      statementId: string;
      found: { bills: unknown[] };
    };
    const applied = await as('POST', `/statements/${statementId}/apply`, {
      bills: found.bills,
      spends: [{ date: '2026-12-02', amountPaise: rs(120), category: 'food' }],
    });
    expect(applied.status).toBe(200);
    return statementId;
  };
  const u = {
    id: s.user.id,
    deviceId: s.deviceId,
    phone,
    as,
    consent,
    upload,
    renew: async () => {},
  };
  await takeQuiz(u);
  await setUpTracker(u);
  for (const type of OPTIONAL) expect((await consent(type, 'granted')).status).toBe(200);
  const expoPushToken = 'ExponentPushToken[me]';
  expect((await as('PUT', '/devices/push-token', { expoPushToken })).status).toBe(204);
  return { ...u, statementId: await upload() };
}
type Member = Awaited<ReturnType<typeof member>>;

const jobDeps = (extra: Partial<Parameters<typeof buildJobDeps>[0]> = {}) =>
  buildJobDeps({
    config: testJobsConfig(),
    db: h.db,
    logger: h.deps.logger,
    clock: h.clock,
    smsSender: h.deps.smsSender as TestSmsSender,
    ...extra,
  });

/** The live bills and entries that came from one statement. */
async function kept(m: Pick<Member, 'statementId'>, statementId = m.statementId) {
  const { bills, entries } = schema;
  const live = await Promise.all([
    h.db.$count(bills, and(eq(bills.statementId, statementId), isNull(bills.deletedAt))),
    h.db.$count(entries, and(eq(entries.statementId, statementId), eq(entries.deleted, false))),
  ]);
  return { bills: live[0], entries: live[1] };
}

/** Tries everything once, and says what happened. */
async function whatHappens(m: Member): Promise<Processing[]> {
  const did = new Set<Processing>();
  const at = h.clock.now();
  h.sender.sent.length = 0;

  // Two pushes due now: a friend's reward (class N) and an export that is ready (class T).
  const due = { userId: m.id, scheduledFor: at, at };
  const [ready] = await h.db
    .insert(schema.privacyRequests)
    .values({
      userId: m.id,
      kind: 'export',
      status: 'ready',
      dueAt: at,
      completedAt: at,
      downloadObject: 'exports/x.json',
      downloadExpiresAt: new Date(at.getTime() + 86_400_000),
    })
    .returning({ id: schema.privacyRequests.id });
  await scheduleNotification(h.db, { ...due, kind: 'N18', dedupeKey: 'N18:friend' });
  await scheduleNotification(h.db, { ...due, kind: 'N04', dedupeKey: `N04:${ready!.id}` });
  await dispatchDue({ ...jobDeps(), push });
  const rows = await h.db.select().from(schema.notifications);
  if (rows.some((r) => r.kind === 'N18' && r.status === 'sent')) did.add('reminder push');
  if (rows.some((r) => r.kind === 'N04' && r.status === 'sent')) did.add('service push');
  expect(push.sent).toHaveLength(
    rows.filter((r) => r.status === 'sent' && r.channel === 'push').length,
  );

  const phrase = { phrase: 'chai sutta', category: 'food', engineVersion: '1.0.0' };
  await m.as('POST', '/parser/corrections', { corrections: [phrase] });
  if ((await h.db.select().from(schema.parserCorrections)).length) did.add('corrections saved');

  const erased: string[] = [];
  const analyticsEraser = async (id: string) => void erased.push(id);
  await eraseWithdrawnAnalytics(jobDeps({ analyticsEraser }));
  if (!erased.includes(m.id)) did.add('analytics data kept');

  const { bills, entries } = await kept(m);
  if (bills === 1 && entries === 1) did.add('statement data kept');

  const saved = await sync(h, m, [ev.create(h, expense(h, rs(99)))]);
  if (saved.body?.results?.[0]?.status === 'applied') did.add('syncing entries');

  // Last: signing in needs no consent, and the member asked for the code.
  await h.sendOtp(m.phone, m.deviceId);
  if (h.sender.lastCodeFor(m.phone)) did.add('login code by SMS');
  return ALL.filter((p) => did.has(p));
}

const latest = async (m: Member) =>
  Object.fromEntries(
    (await m.as('GET', '/consents')).body.consents.map((c: { type: Type; status: string }) => [
      c.type,
      c.status,
    ]),
  );

describe('the matrix', () => {
  it('has a row for every consent type, so a new one can’t ship without a decision', () => {
    expect(Object.keys(MATRIX).sort()).toEqual([...TYPES].sort());
  });

  it('with every consent on, everything happens', async () => {
    expect(await whatHappens(await member())).toEqual(ALL);
  });

  const changeable = TYPES.flatMap((type) => {
    const row = MATRIX[type];
    return 'stops' in row ? [[type, row.stops] as const] : [];
  });

  it.each(changeable)('%s, withdrawn in the app, stops only: %j', async (type, stops) => {
    const m = await member();
    const before = await latest(m);
    expect((await m.consent(type, 'withdrawn')).status).toBe(200);
    expect(await latest(m)).toEqual({ ...before, [type]: 'withdrawn' });
    expect(await whatHappens(m)).toEqual(ALL.filter((p) => !stops.includes(p)));
  });

  it.each(changeable.filter(([type]) => type !== 'account_updates'))(
    '%s, withdrawn by support, stops the same: %j',
    async (type, stops) => {
      const m = await member();
      const before = await latest(m);
      h.clock.advance(1_000);
      const res = await h.adminCall('POST', `/admin/users/${m.id}/consents/${type}/withdraw`, {
        as: await h.addStaff('support'),
        body: { reason: 'Asked for on WhatsApp by the member', ticketRef: 'WA-1' },
      });
      expect(res.status).toBe(204);
      expect(await latest(m)).toEqual({ ...before, [type]: 'withdrawn' });
      expect(await whatHappens(m)).toEqual(ALL.filter((p) => !stops.includes(p)));
    },
  );

  it.each(OPTIONAL)('%s, given again, starts again', async (type) => {
    const m = await member();
    await m.consent(type, 'withdrawn');
    await m.consent(type, 'granted');
    expect(await whatHappens(m)).toEqual(ALL);
  });

  const refused = TYPES.filter((type) => 'refused' in MATRIX[type]);
  it.each(refused)('%s can’t be withdrawn on its own, and nothing stops', async (type) => {
    const m = await member();
    const before = await latest(m);
    const res = await m.consent(type, 'withdrawn');
    expect([res.status, res.body.error.code]).toEqual([409, 'consent_not_changeable']);
    expect(await latest(m)).toEqual(before);
    expect(await whatHappens(m)).toEqual(ALL);
  });

  it('one member’s withdrawals leave another member alone', async () => {
    const m = await member();
    const other = await member();
    for (const type of OPTIONAL) await m.consent(type, 'withdrawn');
    expect(await whatHappens(other)).toEqual(ALL);
  });
});

describe('one statement (statement_processing: one consent per upload)', () => {
  it('deleting its data takes its bills and spends, and leaves the other statement’s', async () => {
    const m = await member();
    const second = await m.upload();
    const consents = await h.db.select().from(schema.consents);
    expect((await m.as('DELETE', `/statements/${m.statementId}/data`)).status).toBe(204);
    expect(await whatHappens(m)).toEqual(ALL.filter((p) => p !== 'statement data kept'));
    expect(await kept(m)).toEqual({ bills: 0, entries: 0 });
    expect(await kept(m, second)).toEqual({ bills: 1, entries: 1 });
    // The proof that each upload was allowed stays (consents §6).
    expect(await h.db.select().from(schema.consents)).toEqual(consents);
  });
});

describe('what ends instead (terms_privacy: deleting the account)', () => {
  it('stops pushes, corrections and sync at once; only a code to sign back in still goes', async () => {
    const m = await member();
    const sent = await m.as('POST', '/auth/otp/send', {
      phone: m.phone,
      deviceId: m.deviceId,
      purpose: 'delete',
    });
    const proof = { otpRequestId: sent.body.otpRequestId, code: h.sender.lastCodeFor(m.phone) };
    expect((await m.as('POST', '/privacy/delete', proof)).status).toBe(202);
    h.clock.advance(31_000);
    expect(await whatHappens(m)).toEqual([
      'login code by SMS',
      'analytics data kept', // until erasure on day 30 (privacy-erasure-analytics.test.ts)
      'statement data kept', // the same
    ]);
    expect((await m.as('GET', '/me')).body.error.code).toBe('session_revoked');
  });
});
