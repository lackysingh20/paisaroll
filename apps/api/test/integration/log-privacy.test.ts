import { schema } from '@paisaroll/db';
import { eq, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DAY_MS } from '../../src/core/clock';
import { buildJobDeps } from '../../src/core/deps';
import type { ExportStore } from '../../src/core/storage';
import { runJob } from '../../src/jobs/run';
import { jobs } from '../../src/jobs/registry';
import { generateCheckins } from '../../src/modules/checkins';
import { expireCoins } from '../../src/modules/coins';
import { closeCycles, creditSalaries } from '../../src/modules/cycle-close';
import {
  checkReceipts,
  dispatchDue,
  scheduleBillReminders,
  scheduleCheckinPushes,
  scheduleCoinExpiryPushes,
  scheduleDailyNudges,
  scheduleFreezePushes,
  scheduleMoneyTypePushes,
  scheduleSalaryDayPushes,
} from '../../src/modules/notifications';
import type { PushMessage, PushSender } from '../../src/modules/notifications/push';
import { eraseDueAccounts } from '../../src/modules/privacy';
import { eraseWithdrawnAnalytics } from '../../src/modules/privacy/analytics-withdrawal';
import { runExports } from '../../src/modules/privacy/export-service';
import { purgeExpired, purgeKeptRecords, purgeLeftStaff } from '../../src/modules/privacy/purge';
import { closeAllStreaks } from '../../src/modules/streaks';
import { testJobsConfig } from '../support/config';
import { DOC_VERSION, useHarness } from '../support/harness';
import { answers, ev, expense } from './domain/helpers';

/**
 * No personal data in the logs (master plan §8; observability §2.3), on the paths that carry it:
 * sign-in, entries, statement upload, export, erasure and every scheduled job. Each path runs
 * twice, once as it should and once with whatever is under it failing with an error that repeats
 * the data, because that is how a phone number usually gets into a log.
 */

// ---- one member, whose every value is easy to find ----

const PHONE = '+919876512340';
const NEW_PHONE = '+919876599990';
const IP = '198.51.100.23';
const NAME = 'Zubeida Marker';
const EMAIL = 'zubeida.marker@example.in';
const PUSH_TOKEN = 'ExponentPushToken[zubeidaMarker]';
const PDF_PASSWORD = 'ZUBE0101';
const NARRATION = 'UPI-ZOYA STORES-zoya@okbank';
/** Rupees. Written and stored in paise; both forms are looked for. */
const AMOUNTS = { salary: 76_543, balance: 42_424, entry: 2_468, bill: 13_579, goal: 87_654 };

const h = useHarness({ exportStore: { put: refuse, delete: refuse, signedUrl: refuse } });

/** Fails the way a client library does: its message repeats what it was given. */
async function refuse(...given: unknown[]): Promise<never> {
  throw new Error(`refused: ${JSON.stringify(given)}`);
}

// ---- everything written, by the logger or straight to the console ----

const secrets = new Set<string>();
let printed: string[] = [];

beforeEach(() => {
  printed = [];
  secrets.clear();
  const fixed = [PHONE, NEW_PHONE, IP, NAME, EMAIL, PUSH_TOKEN, PDF_PASSWORD, NARRATION];
  for (const value of fixed) secrets.add(value);
  for (const phone of [PHONE, NEW_PHONE]) secrets.add(phone.slice(3));
  for (const word of ['Zubeida', 'zubeida', 'ZOYA', 'zoya']) secrets.add(word);
  for (const rupees of Object.values(AMOUNTS)) {
    secrets.add(String(rupees)).add(String(rupees * 100));
    secrets.add(rupees.toLocaleString('en-IN'));
  }
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => {
      printed.push(args.map(String).join(' '));
    });
  }
});
afterEach(async () => {
  vi.restoreAllMocks();
  await h.pool.query('drop function if exists test_refuse cascade');
});

/** Shapes that must not appear whoever they belong to. */
const SHAPES: Record<string, RegExp> = {
  'an Indian mobile number': /(?<![0-9a-f-])(?:\+?91)?[6-9]\d{9}(?![0-9a-f-])/i,
  'an email address': /[\w.+-]+@[\w-]+\.[a-z]{2,}/i,
  'a signed token': /eyJ[\w-]+\.[\w-]+/,
  'a push token': /ExponentPushToken/,
  'an amount': /₹|paise"/i,
};

/** Digits inside an id, a time or a line number are not the secret. */
const occursIn = (line: string, secret: string) =>
  /^\d+$/.test(secret)
    ? new RegExp(`(?<![0-9a-f.:-])${secret}(?![0-9a-f:-])`, 'i').test(line)
    : line.includes(secret);

function expectCleanLogs(atLeast: number, codes: string[] = []) {
  // Stack frames are kept, and pnpm's folders have an "@" in them (hono@4.13.27).
  const lines = [...h.logs.lines, ...printed].map((l) => l.replace(/"stack":"[^"]*"/, '"stack"'));
  const all = [...h.logs.lines, ...printed];
  expect(all.length).toBeGreaterThanOrEqual(atLeast);
  for (const code of codes) expect(all.join('\n')).toContain(`"code":"${code}"`);
  for (const line of all) {
    for (const secret of secrets) {
      if (occursIn(line, secret)) throw new Error(`"${secret}" is in a log line: ${line}`);
    }
  }
  for (const line of lines) {
    for (const [what, shape] of Object.entries(SHAPES)) {
      if (shape.test(line)) throw new Error(`${what} is in a log line: ${line}`);
    }
  }
}

// ---- a statement parser that answers what the test says ----

let parserAnswer: { status: number; body: unknown };
let server: Server;
beforeAll(async () => {
  server = createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.writeHead(parserAnswer.status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(parserAnswer.body));
    });
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  h.deps.config.statementParserUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((ok) => server.close(() => ok())));

const PARSED = {
  bank: 'HDFC',
  period: { from: '2026-09-05', to: '2026-12-04' },
  months_covered: 3,
  transactions: [
    {
      date: '2026-12-02',
      description_masked: NARRATION,
      amount_paise: AMOUNTS.entry * 100,
      direction: 'debit',
      balance_paise: null,
      category: 'food',
      kind: 'spend',
      is_salary: false,
      bill_key: null,
    },
  ],
  salary: { amount_paise: AMOUNTS.salary * 100, day_of_month: 1 },
  bills: [],
  pattern: {
    average_monthly_debit_paise: AMOUNTS.bill * 100,
    monthly_totals: [{ month: '2026-11', debit_paise: AMOUNTS.bill * 100, partial: false }],
    average_by_category: [{ category: 'food', amount_paise: AMOUNTS.entry * 100 }],
    top_categories: [{ category: 'food', amount_paise: AMOUNTS.entry * 100, percent: 100 }],
  },
  closing_balance_paise: AMOUNTS.balance * 100,
  warnings: [],
};

// ---- the member's calls ----

async function member() {
  await h.db.execute(
    sql`update app_config set "values" = "values" || ${JSON.stringify({
      'consent.statement_processing.version': DOC_VERSION,
    })}::jsonb`,
  );
  const s = await h.signIn(PHONE, { attestation: 'pass' });
  secrets.add(s.tokens.accessToken).add(s.tokens.refreshToken);
  let token = s.tokens.accessToken;
  const call = (method: string, path: string, body?: unknown) =>
    h.call(method, path, {
      token,
      ip: IP,
      ...(body === undefined ? {} : { body }),
      headers: { 'idempotency-key': randomUUID() },
    });
  const upload = async () => {
    const form = new FormData();
    const pdf = new TextEncoder().encode(`%PDF-1.7 ${NARRATION}`);
    form.set('file', new Blob([pdf], { type: 'application/pdf' }), `${NAME}.pdf`);
    form.set('password', PDF_PASSWORD);
    form.set('consentDocumentVersion', DOC_VERSION);
    const res = await h.app.request('/statements', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'x-forwarded-for': `${IP}, 35.191.0.1` },
      body: form,
    });
    return res.status;
  };
  const proof = async (purpose: string, phone = PHONE) => {
    h.clock.advance(31_000);
    const sent = await h.sendOtp(phone, s.deviceId, { purpose }, token);
    expect(sent.status).toBe(202);
    return { otpRequestId: sent.body.otpRequestId, code: h.sender.lastCodeFor(phone)! };
  };
  const renew = async () => {
    token = (await h.signIn(PHONE, { deviceId: s.deviceId })).tokens.accessToken;
    secrets.add(token);
  };
  return { ...s, id: s.user.id, call, upload, proof, renew };
}
type Member = Awaited<ReturnType<typeof member>>;

const entryEvent = () =>
  ev.create(h, expense(h, AMOUNTS.entry * 100, { note: `${NAME} ${NARRATION}`.slice(0, 40) }));
const pushEntry = (m: Member) =>
  m.call('POST', '/entries', {
    deviceId: m.deviceId,
    clientTime: h.clock.now().toISOString(),
    outboxOldestAgeSec: 0,
    events: [entryEvent()],
  });
const saveProfile = (m: Member) =>
  m.call('PUT', '/profile/financial', {
    answers: answers({ salary: AMOUNTS.salary }),
    source: 'quiz',
    baseVersion: null,
  });
const trackerBody = { salaryDay: 7, balancePaise: AMOUNTS.balance * 100 };
const billBody = { name: 'Zubeida rent', amountPaise: AMOUNTS.bill * 100, dueDay: 8 };
const goalBody = {
  kind: 'custom',
  tile: 'trip',
  name: 'Zubeida trip',
  targetPaise: AMOUNTS.goal * 100,
  targetDate: '2027-12-01',
};

/** A member with a profile, a tracker, an entry, a bill, a goal, reminders and a push token. */
async function settledMember() {
  const m = await member();
  const ok = async (res: Promise<{ status: number; body: unknown }>) => {
    const { status, body } = await res;
    expect(status, JSON.stringify(body)).toBeLessThan(300);
  };
  await ok(m.call('PATCH', '/me', { name: NAME, email: EMAIL }));
  await ok(saveProfile(m));
  await ok(m.call('PUT', '/tracker/profile', trackerBody));
  await ok(pushEntry(m));
  await ok(m.call('POST', '/bills', billBody));
  await ok(m.call('POST', '/goals', goalBody));
  for (const type of ['reminders', 'analytics']) {
    await ok(
      m.call('PUT', `/consents/${type}`, { status: 'granted', documentVersion: DOC_VERSION }),
    );
  }
  await ok(m.call('PUT', '/devices/push-token', { expoPushToken: PUSH_TOKEN }));
  return m;
}

/** From here, writing to these tables fails with an error that repeats the whole row. */
async function breakTables(...tables: string[]) {
  await h.pool.query(`
    create or replace function test_refuse() returns trigger language plpgsql as $$ begin
      raise exception 'refused %', to_jsonb(new) using detail = to_jsonb(new)::text;
    end $$;`);
  for (const table of tables) {
    await h.pool.query(
      `create trigger test_refuse before insert or update on ${table}
       for each row execute function test_refuse()`,
    );
  }
}

// ---- the api ----

describe('api log lines carry no personal data', () => {
  it('sign-in: codes, wrong codes, refresh, reuse, a new number', async () => {
    const m = await member();
    secrets.add(h.sender.lastCodeFor(PHONE)!);
    await m.call('POST', '/auth/otp/verify', {
      otpRequestId: randomUUID(),
      phone: PHONE,
      code: '918273',
      device: { deviceId: m.deviceId, platform: 'android', appVersion: '1.0.0' },
      consents: [],
    });
    secrets.add('918273');
    const body = { refreshToken: m.tokens.refreshToken, deviceId: m.deviceId };
    const first = await m.call('POST', '/auth/refresh', body);
    secrets.add(first.body.accessToken).add(first.body.refreshToken);
    await h.call('GET', '/me', { token: first.body.accessToken });
    h.clock.advance(120_000);
    expect((await m.call('POST', '/auth/refresh', body)).status).toBe(401);
    await m.renew();
    const change = { ...(await m.proof('phone_change', NEW_PHONE)), phone: NEW_PHONE };
    secrets.add(change.code);
    expect((await m.call('POST', '/me/phone', change)).status).toBe(200);
    expectCleanLogs(8, ['otp_sent', 'refresh_reused', 'phone_changed']);
  });

  it('sign-in when the SMS provider fails and repeats the number and the code', async () => {
    const send = vi.spyOn(h.sender, 'send').mockImplementation(async (message) => {
      secrets.add(message.code);
      return refuse(message);
    });
    expect((await h.sendOtp(PHONE, randomUUID())).status).toBe(503);
    expect(send).toHaveBeenCalled();
    expectCleanLogs(2, ['otp_send_failed']);
  });

  it('profile, entries, bills and goals, and the same refused as malformed', async () => {
    const m = await settledMember();
    const wrong = { [EMAIL]: PHONE, note: NARRATION, amountPaise: `${AMOUNTS.entry * 100}` };
    const refused = await Promise.all([
      m.call('PATCH', '/me', { name: 7, email: PHONE }),
      m.call('PUT', '/profile/financial', wrong),
      m.call('POST', '/entries', wrong),
      m.call('POST', '/bills', wrong),
      m.call('POST', '/goals', wrong),
      m.call('GET', `/goals/${encodeURIComponent(EMAIL)}/deposits?phone=${PHONE}`),
    ]);
    expect(refused.map((r) => r.status)).toEqual([400, 400, 400, 400, 400, 400]);
    expectCleanLogs(15, ['invalid_request']);
  });

  it('the same when the database refuses the row and repeats it', async () => {
    const m = await member();
    await breakTables('users', 'financial_profiles', 'entries', 'sync_events', 'bills', 'goals');
    const failed = [
      await m.call('PATCH', '/me', { name: NAME, email: EMAIL }),
      await saveProfile(m),
    ];
    await h.pool.query('drop function test_refuse cascade');
    expect((await saveProfile(m)).status).toBe(200);
    expect((await m.call('PUT', '/tracker/profile', trackerBody)).status).toBe(200);
    await breakTables('entries', 'sync_events', 'bills', 'goals');
    failed.push(
      await pushEntry(m),
      await m.call('POST', '/bills', billBody),
      await m.call('POST', '/goals', goalBody),
    );
    expect(failed.map((r) => r.status)).toEqual([500, 500, 500, 500, 500]);
    expectCleanLogs(10, ['internal_error']);
  });

  it('statement upload: read, refused, unreadable answer, no answer', async () => {
    const m = await settledMember();
    parserAnswer = { status: 200, body: PARSED };
    expect(await m.upload()).toBe(200);
    parserAnswer = { status: 422, body: { code: 'password_wrong', message: PDF_PASSWORD } };
    await m.upload();
    parserAnswer = { status: 500, body: { detail: `${NARRATION} ${PDF_PASSWORD}` } };
    expect(await m.upload()).toBe(503);
    const url = h.deps.config.statementParserUrl;
    h.deps.config.statementParserUrl = 'http://127.0.0.1:1';
    expect(await m.upload()).toBe(503);
    h.deps.config.statementParserUrl = url;
    expectCleanLogs(8, ['statement_parser_bad_answer', 'statement_parser_unreachable']);
  });

  it('export and deletion requests', async () => {
    const m = await settledMember();
    const exportCode = await m.proof('export');
    secrets.add(exportCode.code);
    expect((await m.call('POST', '/privacy/export', exportCode)).status).toBe(202);
    const deleteCode = await m.proof('delete');
    secrets.add(deleteCode.code);
    expect((await m.call('POST', '/privacy/delete', deleteCode)).status).toBe(202);
    expectCleanLogs(8);
  });
});

// ---- the scheduled jobs ----

const sentPushes: PushMessage[] = [];
const pushOk: PushSender = {
  async send(messages) {
    sentPushes.push(...messages);
    return messages.map((_m, i) => ({ status: 'ok', id: `ticket-${i}` }));
  },
  receipts: async (ids) => new Map(ids.map((id) => [id, { status: 'error', error: 'Unknown' }])),
};
const pushFails: PushSender = { send: refuse, receipts: refuse };

function jobDeps(options: { exportStore?: ExportStore; failing?: boolean } = {}) {
  return {
    ...buildJobDeps({
      config: testJobsConfig(),
      db: h.db,
      logger: h.deps.logger,
      clock: h.clock,
      exportStore: options.exportStore ?? {
        put: async () => {},
        delete: async () => {},
        signedUrl: async () => '',
      },
      ...(options.failing ? { analyticsEraser: refuse, exportReadyNotice: refuse } : {}),
    }),
    push: options.failing ? pushFails : pushOk,
  };
}

/** What each scheduled job calls (`src/jobs`), in the order of a day. */
async function runAllJobs(deps: ReturnType<typeof jobDeps>) {
  await creditSalaries(deps);
  await closeCycles(deps);
  await scheduleSalaryDayPushes(deps);
  await closeAllStreaks(deps);
  await scheduleFreezePushes(deps);
  await scheduleMoneyTypePushes(deps);
  await expireCoins(deps);
  await scheduleCoinExpiryPushes(deps);
  await scheduleBillReminders(deps);
  await scheduleDailyNudges(deps);
  await generateCheckins(deps);
  await scheduleCheckinPushes(deps);
  await dispatchDue(deps);
}
async function runPrivacyJob(deps: ReturnType<typeof jobDeps>) {
  await eraseDueAccounts(deps);
  await runExports(deps);
  await eraseWithdrawnAnalytics(deps);
  await purgeExpired(deps);
  await purgeKeptRecords(deps);
  await purgeLeftStaff(deps);
}

/** Salary day, at the default reminder time, so every job has something to do. */
const SALARY_DAY = '2026-12-07T15:30:00.000Z';

describe('job log lines carry no personal data', () => {
  it('the daily jobs and the pushes they send', async () => {
    await settledMember();
    sentPushes.length = 0;
    h.logs.lines.length = 0;
    h.clock.set(SALARY_DAY);
    await runAllJobs(jobDeps());
    expect(sentPushes.length).toBeGreaterThan(0);
    const device = { userId: randomUUID(), ticketId: 'ticket-0' };
    const [row] = await h.db.select().from(schema.devices);
    await checkReceipts({ db: h.db, push: pushOk, logger: h.deps.logger }, [
      { ...device, deviceId: row!.id, token: PUSH_TOKEN } as never,
    ]);
    expectCleanLogs(2, ['notification_sent', 'push_receipt_error']);
  });

  it('the daily jobs when the database and the push service fail and repeat the data', async () => {
    const m = await settledMember();
    h.logs.lines.length = 0;
    h.clock.set(SALARY_DAY);
    await breakTables('entries', 'monthly_summaries', 'streaks', 'balance_updates');
    await runAllJobs(jobDeps({ failing: true }));
    await h.pool.query('drop function test_refuse cascade');
    await scheduleDailyNudges(jobDeps());
    await h.db
      .update(schema.notifications)
      .set({ scheduledFor: h.clock.now(), status: 'scheduled' } as never)
      .where(eq(schema.notifications.userId, m.id));
    await dispatchDue(jobDeps({ failing: true }));
    expectCleanLogs(2, ['job_user_failed', 'notification_provider_error']);
  });

  it('export and erasure, working and failing', async () => {
    const m = await settledMember();
    for (const purpose of ['export', 'delete']) {
      const proof = await m.proof(purpose);
      secrets.add(proof.code);
      expect((await m.call('POST', `/privacy/${purpose}`, proof)).status).toBe(202);
    }
    h.logs.lines.length = 0;
    // The upload is refused with the whole file in the message.
    const failing = { put: refuse, delete: refuse, signedUrl: refuse };
    await runPrivacyJob(jobDeps({ failing: true, exportStore: failing }));
    await runPrivacyJob(jobDeps());
    h.clock.advance(31 * DAY_MS);
    await runPrivacyJob(jobDeps({ failing: true, exportStore: failing }));
    await runPrivacyJob(jobDeps());
    expectCleanLogs(4, [
      'privacy_export_failed',
      'privacy_export_ready',
      'privacy_deletion_failed',
      'privacy_deletion_completed',
    ]);
  });

  it('a job that throws, whatever its error says', async () => {
    const throws = () => refuse(PHONE, NAME, AMOUNTS, NARRATION);
    const all = Object.fromEntries(Object.keys(jobs).map((name) => [name, throws]));
    for (const name of Object.keys(jobs)) expect(await runJob(name, all as never)).toBe(1);
    expectCleanLogs(Object.keys(jobs).length, ['job_failed']);
  });
});
