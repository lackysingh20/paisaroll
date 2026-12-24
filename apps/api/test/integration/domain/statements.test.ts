import {
  applyStatement,
  deleteStatementData,
  listStatements,
  uploadStatement,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { and, eq, sql } from 'drizzle-orm';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { closeCycles } from '../../../src/modules/cycle-close';
import { DOC_VERSION, expectContract, useHarness } from '../../support/harness';
import {
  assertNoScoreNames,
  ev,
  expense,
  nextPhone,
  push,
  rs,
  setUpTracker,
  takeQuiz,
} from './helpers';

// The test clock starts on Sunday 6 Dec 2026, 10:00 IST. With salary day 1 the cycle is 1–31 Dec.
const h = useHarness();
const DAY = 86_400_000;
const MB = 1024 * 1024;

// ---- a fake statement parser speaking WS5's wire contract (statement-parser.md) ----

interface Seen {
  path: string;
  password: string | null;
  today: string | null;
  requestId: string | null;
  authorization: string | null;
  bytes: number;
}
const seen: Seen[] = [];
let reply: () => { status: number; body: unknown };
let server: Server;

const txn = (
  date: string,
  rupees: number,
  extra: Partial<{
    direction: string;
    category: string | null;
    kind: string | null;
    is_salary: boolean;
    description_masked: string;
  }> = {},
) => ({
  date,
  description_masked: 'UPI-SHOP-XXXX1234',
  amount_paise: rs(rupees),
  direction: 'debit',
  balance_paise: null,
  category: 'food',
  kind: 'spend',
  is_salary: false,
  bill_key: null,
  ...extra,
});

const parsed = (extra: Record<string, unknown> = {}) => ({
  bank: 'HDFC',
  period: { from: '2026-06-05', to: '2026-12-04' },
  months_covered: 6,
  transactions: [
    txn('2026-11-28', 450), // last cycle: never offered
    txn('2026-12-01', 80_000, {
      direction: 'credit',
      category: null,
      kind: null,
      is_salary: true,
      description_masked: 'NEFT ACME PAYROLL',
    }),
    txn('2026-12-02', 1_200, { description_masked: 'BIGBASKET' }),
    txn('2026-12-03', 5_000, { category: null, kind: 'savings' }), // not a spend
    txn('2026-12-04', 300, { category: 'travel', description_masked: 'UBER TRIP' }),
  ],
  salary: { amount_paise: rs(80_000), day_of_month: 1 },
  bills: [
    { key: 'b1', name: 'Airtel', amount_paise: rs(599), day_of_month: 12, category: 'bills' },
    {
      key: 'b2',
      name: 'Rent R Kumar',
      amount_paise: rs(18_000),
      day_of_month: 5,
      category: 'rent',
    },
  ],
  pattern: {
    average_monthly_debit_paise: rs(32_000),
    monthly_totals: [
      { month: '2026-11', debit_paise: rs(31_000), partial: false },
      { month: '2026-12', debit_paise: rs(6_500), partial: true },
    ],
    average_by_category: [
      { category: 'rent', amount_paise: rs(18_000) },
      { category: 'food', amount_paise: rs(6_500) },
    ],
    top_categories: [
      { category: 'rent', amount_paise: rs(18_000), percent: 56 },
      { category: 'food', amount_paise: rs(6_400), percent: 20 },
    ],
  },
  closing_balance_paise: rs(61_200),
  warnings: [],
  ...extra,
});

function toWebRequest(req: IncomingMessage) {
  return new Request(`http://parser${req.url}`, {
    method: req.method,
    headers: req.headers as Record<string, string>,
    body: Readable.toWeb(req) as ReadableStream,
    duplex: 'half',
  } as RequestInit);
}

beforeAll(async () => {
  server = createServer((req, res) => {
    void (async () => {
      const form = await toWebRequest(req).formData();
      const file = form.get('file') as File;
      seen.push({
        path: req.url ?? '',
        password: form.get('password') as string | null,
        today: form.get('today') as string | null,
        requestId: (req.headers['x-request-id'] as string | undefined) ?? null,
        authorization: req.headers.authorization ?? null,
        bytes: file.size,
      });
      const out = reply();
      res.writeHead(out.status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(out.body));
    })();
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  h.deps.config.statementParserUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((ok) => server.close(() => ok())));

beforeEach(async () => {
  seen.length = 0;
  reply = () => ({ status: 200, body: parsed() });
  // The harness seeds the signup consents; the statement tick needs its own live version.
  await h.db.execute(
    sql`update app_config set "values" = "values" || ${JSON.stringify({
      'consent.statement_processing.version': DOC_VERSION,
    })}::jsonb`,
  );
});

// ---- a user that can also post multipart ----

async function uploader() {
  const phone = nextPhone();
  const s = await h.signIn(phone);
  let token = s.tokens.accessToken;
  const auth = () => ({
    authorization: `Bearer ${token}`,
    'x-forwarded-for': '203.0.113.10, 35.191.0.1',
  });
  const as = async (method: string, path: string, body?: unknown) => {
    const res = await h.call(method, path, { token, ...(body === undefined ? {} : { body }) });
    assertNoScoreNames(res.body);
    return res;
  };
  const upload = async (
    opts: {
      bytes?: number;
      password?: string;
      consent?: string | null;
      /** Where `%PDF-` starts; null for a file that isn't a PDF. */
      pdfAt?: number | null;
    } = {},
  ) => {
    const form = new FormData();
    const pdf = new Uint8Array(opts.bytes ?? 2_000);
    if (opts.pdfAt !== null) pdf.set(new TextEncoder().encode('%PDF-1.7'), opts.pdfAt ?? 0);
    form.set('file', new Blob([pdf], { type: 'application/pdf' }), 'statement.pdf');
    if (opts.password !== undefined) form.set('password', opts.password);
    if (opts.consent !== null) form.set('consentDocumentVersion', opts.consent ?? DOC_VERSION);
    const res = await h.app.request('/statements', { method: 'POST', headers: auth(), body: form });
    const text = await res.text();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const body: any = text ? JSON.parse(text) : undefined;
    assertNoScoreNames(body);
    return { status: res.status, headers: res.headers, body };
  };
  const renew = async () => {
    token = (await h.signIn(phone, { deviceId: s.deviceId })).tokens.accessToken;
  };
  return { id: s.user.id, deviceId: s.deviceId, as, upload, renew };
}
type Uploader = Awaited<ReturnType<typeof uploader>>;

async function tracked() {
  const u = await uploader();
  await takeQuiz(u); // salary ₹50,000
  await setUpTracker(u); // salary day 1, balance ₹50,000
  return u;
}

async function parsedStatement(u: Uploader) {
  const res = await u.upload();
  expectContract(res, uploadStatement, 200);
  return res.body;
}

const statementRows = (userId: string) =>
  h.db.select().from(schema.statements).where(eq(schema.statements.userId, userId));

const nothingApplied = { bills: [], spends: [] };

describe('statement upload (PRD §6.13–6.14; statement-parser.md)', () => {
  it('reads the PDF once and returns the pattern; keeps only the summary and the grant', async () => {
    const u = await tracked();
    const res = await u.upload({ password: 'CUST1234' });
    expectContract(res, uploadStatement, 200);
    expect(res.body).toMatchObject({
      bank: 'HDFC',
      period: { from: '2026-06-05', to: '2026-12-04' },
      monthsCovered: 6,
      warnings: [],
      pattern: {
        averageMonthlySpendPaise: rs(32_000),
        monthlyTotals: [
          { month: '2026-11', spentPaise: rs(31_000), partial: false },
          { month: '2026-12', spentPaise: rs(6_500), partial: true },
        ],
        topCategories: [
          { category: 'rent', amountPaise: rs(18_000), percent: 56 },
          expect.anything(),
        ],
        usualByCategory: [{ category: 'rent', amountPaise: rs(18_000) }, expect.anything()],
      },
      found: {
        salary: { amountPaise: rs(80_000), dayOfMonth: 1 },
        bills: [
          { key: 'b1', name: 'Airtel', amountPaise: rs(599), dayOfMonth: 12, category: 'bills' },
          expect.objectContaining({ key: 'b2' }),
        ],
        closingBalance: { amountPaise: rs(61_200), on: '2026-12-04' },
      },
    });

    // The password and today reach the parser; nothing else is kept.
    expect(seen).toEqual([
      expect.objectContaining({
        path: '/v1/parse',
        password: 'CUST1234',
        today: '2026-12-06',
        bytes: 2_000,
        authorization: null,
      }),
    ]);
    expect(seen[0]!.requestId).toMatch(/^[A-Za-z0-9._-]{8,64}$/);
    expect(h.logs.lines.join('\n')).not.toMatch(/CUST1234|BIGBASKET/);
    const [row] = await statementRows(u.id);
    expect(row).toMatchObject({ status: 'parsed', bank: 'HDFC', transactionCount: 5 });
    expect(JSON.stringify(row!.pattern)).not.toMatch(/BIGBASKET|UBER|PAYROLL|CUST1234/);
    const [grant] = await h.db
      .select()
      .from(schema.consents)
      .where(eq(schema.consents.id, row!.consentId));
    expect(grant).toMatchObject({
      userId: u.id,
      type: 'statement_processing',
      status: 'granted',
      documentVersion: DOC_VERSION,
    });
    expect(await h.db.select().from(schema.entries).where(eq(schema.entries.userId, u.id))).toEqual(
      [],
    );

    const list = await u.as('GET', '/statements');
    expectContract(list, listStatements, 200);
    expect(list.body.statements).toEqual([
      {
        id: res.body.statementId,
        bank: 'HDFC',
        uploadedAt: h.clock.now().toISOString(),
        period: { from: '2026-06-05', to: '2026-12-04' },
        status: 'parsed',
      },
    ]);
  });

  it("offers this cycle's spend debits, marking the ones already added (Proposed)", async () => {
    const u = await tracked();
    const pushed = await push(h, u, [
      ev.create(h, expense(h, rs(1_200), { entryDate: '2026-12-02' })),
    ]);
    expect(pushed.body.results).toEqual([expect.objectContaining({ status: 'applied' })]);
    const body = await parsedStatement(u);
    expect(body.thisCycleDebits).toEqual([
      {
        date: '2026-12-02',
        amountPaise: rs(1_200),
        category: 'food',
        description: 'BIGBASKET',
        likelyDuplicate: true,
      },
      {
        date: '2026-12-04',
        amountPaise: rs(300),
        category: 'travel',
        description: 'UBER TRIP',
        likelyDuplicate: false,
      },
    ]);
  });

  it('needs the statement tick, with the live version, on every upload (consents §4.5)', async () => {
    const u = await tracked();
    const none = await u.upload({ consent: null });
    expectContract(none, uploadStatement, 400);
    expect(none.body.error.code).toBe('consent_required');
    const old = await u.upload({ consent: '2020-01-01' });
    expectContract(old, uploadStatement, 400);
    expect(old.body.error.code).toBe('consent_version_outdated');
    expect(seen).toEqual([]);
    expect(await statementRows(u.id)).toEqual([]);
  });

  it('refuses a file over 10 MB without reading it', async () => {
    const u = await tracked();
    const big = await u.upload({ bytes: 10 * MB + 1 });
    expectContract(big, uploadStatement, 413);
    expect(big.body.error.code).toBe('statement_too_large');
    // A request far over the limit is cut off while it is still arriving.
    const huge = await u.upload({ bytes: 12 * MB });
    expectContract(huge, uploadStatement, 413);
    expect(huge.body.error.code).toBe('statement_too_large');
    expect(seen).toEqual([]);
  });

  it("refuses a file that isn't a PDF without reading it, and it doesn't count (owner 2026-12-12)", async () => {
    const u = await tracked();
    for (let i = 0; i < 6; i += 1) {
      const res = await u.upload({ pdfAt: null });
      expectContract(res, uploadStatement, 422);
      expect(res.body.error).toMatchObject({
        code: 'statement_not_pdf',
        message: 'Please upload your statement as a PDF.',
      });
    }
    expect(seen).toEqual([]);
    expect(await statementRows(u.id)).toEqual([]);
    // Like the parser, the header may start anywhere in the first 1024 bytes.
    expectContract(await u.upload({ pdfAt: 1_000 }), uploadStatement, 200);
  });

  it("passes the parser's errors on with its own words, and records the failed upload", async () => {
    const u = await tracked();
    reply = () => ({
      status: 401,
      body: {
        code: 'password_required',
        message: 'This PDF has a password. Enter it to continue.',
      },
    });
    const locked = await u.upload();
    expectContract(locked, uploadStatement, 422);
    expect(locked.body.error).toMatchObject({
      code: 'statement_password_required',
      message: 'This PDF has a password. Enter it to continue.',
    });
    reply = () => ({ status: 413, body: { code: 'too_large', message: 'This file is too big.' } });
    expectContract(await u.upload(), uploadStatement, 413);
    reply = () => ({
      status: 422,
      body: { code: 'too_short', message: 'Upload at least 3 months.' },
    });
    const short = await u.upload();
    expect(short.body.error.code).toBe('statement_too_short');

    const list = await u.as('GET', '/statements');
    expect(
      list.body.statements.map((s: { status: string; bank: unknown }) => [s.status, s.bank]),
    ).toEqual([
      ['failed', null],
      ['failed', null],
      ['failed', null],
    ]);
    expect((await statementRows(u.id)).map((r) => r.failureCode).sort()).toEqual([
      'password_required',
      'too_large',
      'too_short',
    ]);
  });

  it('records when the file left memory, as the parse returns, parsed or failed (retention §5 rule 4)', async () => {
    const u = await tracked();
    // Each parse takes 1.5 s on the test clock.
    const parse = (out: { status: number; body: unknown }) => () => {
      h.clock.advance(1_500);
      return out;
    };
    reply = parse({ status: 200, body: parsed() });
    await parsedStatement(u);
    reply = parse({
      status: 401,
      body: {
        code: 'password_required',
        message: 'This PDF has a password. Enter it to continue.',
      },
    });
    expectContract(await u.upload(), uploadStatement, 422);
    reply = parse({ status: 500, body: { code: 'internal_error', message: 'x' } });
    expectContract(await u.upload(), uploadStatement, 503);

    const rows = await statementRows(u.id);
    expect(rows.map((r) => r.failureCode).sort()).toEqual([
      null,
      'parser_unavailable',
      'password_required',
    ]);
    for (const r of rows) {
      expect(r.fileDeletedAt, r.status).toEqual(new Date(r.uploadedAt.getTime() + 1_500));
    }
  });

  it('answers 503 when the parser is down or answers nonsense', async () => {
    const u = await tracked();
    reply = () => ({ status: 500, body: { code: 'internal_error', message: 'x' } });
    const down = await u.upload();
    expectContract(down, uploadStatement, 503);
    expect(down.body.error.code).toBe('statement_parser_unavailable');
    reply = () => ({ status: 200, body: { bank: 'HDFC' } });
    const nonsense = await u.upload();
    expectContract(nonsense, uploadStatement, 503);
    expect(nonsense.body.error.code).toBe('statement_parser_unavailable');
  });

  it("reads the parser's answer with the shared contract (packages/contracts internal/parser)", async () => {
    const u = await tracked();
    // Eating out (CL 61) is a dictionary category the parser now sends.
    reply = () => ({
      status: 200,
      body: parsed({
        transactions: [txn('2026-12-02', 650, { category: 'eating_out' })],
      }),
    });
    expectContract(await u.upload(), uploadStatement, 200);
    // A kind outside the contract's list is an answer outside the contract.
    reply = () => ({
      status: 200,
      body: parsed({ transactions: [txn('2026-12-02', 650, { kind: 'gift' })] }),
    });
    const odd = await u.upload();
    expectContract(odd, uploadStatement, 503);
    expect(odd.body.error.code).toBe('statement_parser_unavailable');
    // The parser's own request and server errors are not the user's to fix.
    reply = () => ({ status: 400, body: { code: 'invalid_request', message: 'x' } });
    const bad = await u.upload();
    expectContract(bad, uploadStatement, 503);
    expect(bad.body.error.code).toBe('statement_parser_unavailable');
  });

  it('allows 5 parse attempts a day, failures included; the next IST day starts again', async () => {
    const u = await tracked();
    reply = () => ({
      status: 401,
      body: { code: 'password_incorrect', message: "That password didn't work." },
    });
    for (let i = 0; i < 5; i += 1) expect((await u.upload()).status).toBe(422);
    const sixth = await u.upload();
    expectContract(sixth, uploadStatement, 429);
    expect(Number(sixth.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(seen).toHaveLength(5);

    h.clock.advance(DAY);
    await u.renew();
    reply = () => ({ status: 200, body: parsed() });
    expectContract(await u.upload(), uploadStatement, 200);
  });
});

describe('statement apply (PRD §6.15; J10)', () => {
  it('adds the ticked bills, balance and spends; a different salary is a salary change', async () => {
    const u = await tracked();
    const s = await parsedStatement(u);
    const res = await u.as('POST', `/statements/${s.statementId}/apply`, {
      salary: { amountPaise: rs(80_000), dayOfMonth: 2 },
      bills: [s.found.bills[0]],
      balancePaise: rs(61_200),
      spends: [{ date: '2026-12-04', amountPaise: rs(300), category: 'travel', note: 'Uber' }],
    });
    expectContract(res, applyStatement, 200);
    expect(res.body).toEqual({ salary: true, bills: 1, balance: true, spends: 1 });

    const bills = (await u.as('GET', '/bills')).body.bills;
    expect(bills).toEqual([
      expect.objectContaining({
        name: 'Airtel',
        amountPaise: rs(599),
        dueDay: 12,
        category: 'bills',
        source: 'statement',
      }),
    ]);
    const pulled = await u.as('GET', '/entries');
    expect(pulled.body.changes).toEqual([
      expect.objectContaining({
        type: 'expense',
        source: 'statement',
        amountPaise: rs(300),
        category: 'travel',
        note: 'Uber',
        entryDate: '2026-12-04',
      }),
    ]);
    expect((await u.as('GET', '/tracker/summary')).body.balancePaise).toBe(rs(61_200));
    expect((await u.as('GET', '/profile/financial')).body.answers.salary.value).toBe(rs(80_000));
    // The salary day moves from the next cycle, like an edit in P-Setup.
    expect((await u.as('GET', '/tracker/profile')).body).toMatchObject({
      salaryDay: 1,
      nextSalaryDay: 2,
    });

    const again = await u.as('POST', `/statements/${s.statementId}/apply`, nothingApplied);
    expectContract(again, applyStatement, 409);
    expect(again.body.error.code).toBe('statement_already_applied');
    expect((await u.as('GET', '/statements')).body.statements[0].status).toBe('applied');
  });

  it('keeps the saved salary and balance when they are not ticked', async () => {
    const u = await tracked();
    const s = await parsedStatement(u);
    const res = await u.as('POST', `/statements/${s.statementId}/apply`, nothingApplied);
    expect(res.body).toEqual({ salary: false, bills: 0, balance: false, spends: 0 });
    expect((await u.as('GET', '/profile/financial')).body.answers.salary.value).toBe(rs(50_000));
    expect((await u.as('GET', '/tracker/summary')).body.balancePaise).toBe(rs(50_000));
  });

  it('sets up the tracker from the statement when there is none (owner ruling 2026-12-12)', async () => {
    const u = await uploader();
    await takeQuiz(u);
    const s = await parsedStatement(u);
    const noBalance = await u.as('POST', `/statements/${s.statementId}/apply`, {
      salary: { amountPaise: rs(50_000), dayOfMonth: 1 },
      ...nothingApplied,
    });
    expectContract(noBalance, applyStatement, 400);

    const res = await u.as('POST', `/statements/${s.statementId}/apply`, {
      salary: { amountPaise: rs(50_000), dayOfMonth: 1 },
      balancePaise: rs(61_200),
      ...nothingApplied,
    });
    expectContract(res, applyStatement, 200);
    expect(res.body).toEqual({ salary: true, bills: 0, balance: true, spends: 0 });
    expect((await u.as('GET', '/tracker/profile')).body).toMatchObject({
      salaryDay: 1,
      nextSalaryDay: null,
    });
    expect((await u.as('GET', '/coins')).body.balance).toBe(50); // tracker setup
  });

  it('takes only bills the statement found, and spends inside the entry window', async () => {
    const u = await tracked();
    const s = await parsedStatement(u);
    const made = {
      key: 'zz',
      name: 'Made up',
      amountPaise: rs(100),
      dayOfMonth: 3,
      category: 'bills',
    };
    const fake = await u.as('POST', `/statements/${s.statementId}/apply`, {
      bills: [made],
      spends: [],
    });
    expectContract(fake, applyStatement, 400);
    const old = await u.as('POST', `/statements/${s.statementId}/apply`, {
      bills: [],
      spends: [{ date: '2026-10-20', amountPaise: rs(100), category: 'food' }],
    });
    expectContract(old, applyStatement, 400);
    // Nothing was half-applied.
    expect((await u.as('GET', '/bills')).body.bills).toEqual([]);
    expect((await statementRows(u.id))[0]!.status).toBe('parsed');
  });

  it("a statement spend clears that day's no-spend mark (CL 70)", async () => {
    const u = await tracked();
    // A no-spend tap is only for the day it is logged (CL 33): today, Sunday 6 Dec.
    const tapped = await push(h, u, [ev.noSpend(h)]);
    expect(tapped.body.results).toEqual([expect.objectContaining({ status: 'applied' })]);
    const s = await parsedStatement(u);
    await u.as('POST', `/statements/${s.statementId}/apply`, {
      bills: [],
      spends: [{ date: '2026-12-06', amountPaise: rs(300), category: 'travel' }],
    });
    const [mark] = await h.db
      .select()
      .from(schema.noSpendDays)
      .where(eq(schema.noSpendDays.userId, u.id));
    expect(mark!.cancelledAt).not.toBeNull();
  });
  it('a spend dated in the cycle just closed updates its monthly read (CL 63; engine-spec §13.7 rule 5)', async () => {
    h.clock.set('2026-11-10T04:30:00.000Z');
    const u = await tracked();
    h.clock.set('2026-11-30T18:40:00.000Z'); // 1 Dec 00:10 IST
    await u.renew();
    expect(await closeCycles(h.deps)).toMatchObject({ closed: 1 });
    h.clock.set('2026-12-03T04:30:00.000Z');
    await u.renew();
    const s = await parsedStatement(u);
    const res = await u.as('POST', `/statements/${s.statementId}/apply`, {
      bills: [],
      spends: [{ date: '2026-11-30', amountPaise: rs(700), category: 'shopping' }],
    });
    expectContract(res, applyStatement, 200);
    const [summary] = await h.db
      .select()
      .from(schema.monthlySummaries)
      .where(eq(schema.monthlySummaries.userId, u.id));
    expect(summary).toMatchObject({
      cycleStart: '2026-11-01',
      updatedWithLateEntries: true,
      spentPaise: rs(700),
    });
  });
});

describe('statement data (consents §4.8–4.9, §7)', () => {
  it('"Delete data from this statement" removes its bills and spends; the audit row stays', async () => {
    const u = await tracked();
    const s = await parsedStatement(u);
    await u.as('POST', `/statements/${s.statementId}/apply`, {
      bills: s.found.bills,
      spends: [{ date: '2026-12-02', amountPaise: rs(1_200), category: 'food' }],
    });
    const pushed = await push(h, u, [ev.create(h, expense(h, rs(99)))]);
    expect(pushed.body.results).toEqual([expect.objectContaining({ status: 'applied' })]);
    const before = await u.as('GET', '/entries');

    const res = await u.as('DELETE', `/statements/${s.statementId}/data`);
    expectContract(res, deleteStatementData, 204);
    expect((await u.as('GET', '/bills')).body.bills).toEqual([]);
    const after = await u.as('GET', `/entries?cursor=${before.body.nextCursor}`);
    expect(after.body.changes).toEqual([expect.objectContaining({ deleted: true })]);
    const live = await h.db
      .select()
      .from(schema.entries)
      .where(and(eq(schema.entries.userId, u.id), eq(schema.entries.deleted, false)));
    expect(live.map((e) => e.amountPaise)).toEqual([rs(99)]);

    const list = await u.as('GET', '/statements');
    expect(list.body.statements[0]).toMatchObject({ status: 'data_deleted', bank: 'HDFC' });
    expectContract(
      await u.as('DELETE', `/statements/${s.statementId}/data`),
      deleteStatementData,
      204,
    );
  });

  it("never shows or changes another user's statement", async () => {
    const a = await tracked();
    const b = await tracked();
    const s = await parsedStatement(a);
    expect((await b.as('GET', '/statements')).body.statements).toEqual([]);
    expectContract(
      await b.as('POST', `/statements/${s.statementId}/apply`, nothingApplied),
      applyStatement,
      404,
    );
    expectContract(
      await b.as('DELETE', `/statements/${s.statementId}/data`),
      deleteStatementData,
      404,
    );
    expect((await statementRows(a.id))[0]!.status).toBe('parsed');
  });
});

// CL 83 (owner, 2026-12-20): deleting a statement's spends dated in the cycle that just closed.
// Inside the late-entry window (to salary day + 6) the closed cycle is worked out again, as for any
// late entry; after it, the closed cycle is final and only the live balance moves.
describe('statement data dated in the closed cycle (CL 83)', () => {
  const closedSummary = async (userId: string) =>
    (
      await h.db
        .select()
        .from(schema.monthlySummaries)
        .where(eq(schema.monthlySummaries.userId, userId))
    )[0]!;
  const novPlan = async (userId: string) =>
    (
      await h.db
        .select()
        .from(schema.monthlyPlans)
        .where(
          and(
            eq(schema.monthlyPlans.userId, userId),
            eq(schema.monthlyPlans.cycleStart, '2026-11-01'),
          ),
        )
    )[0]!;
  const balance = async (u: Uploader) =>
    (await u.as('GET', '/tracker/summary')).body.balancePaise as number;

  /** November closed on 1 Dec; on 3 Dec a statement adds ₹700 of Shopping dated 30 Nov. */
  async function lateStatementSpend() {
    h.clock.set('2026-11-10T04:30:00.000Z');
    const u = await tracked();
    h.clock.set('2026-11-30T18:40:00.000Z'); // 1 Dec 00:10 IST
    await u.renew();
    expect(await closeCycles(h.deps)).toMatchObject({ closed: 1 });
    const closedPlan = await novPlan(u.id);
    h.clock.set('2026-12-03T04:30:00.000Z');
    await u.renew();
    const s = await parsedStatement(u);
    expectContract(
      await u.as('POST', `/statements/${s.statementId}/apply`, {
        bills: [],
        spends: [{ date: '2026-11-30', amountPaise: rs(700), category: 'shopping' }],
      }),
      applyStatement,
      200,
    );
    expect(await closedSummary(u.id)).toMatchObject({
      updatedWithLateEntries: true,
      spentPaise: rs(700),
    });
    return { u, statementId: s.statementId as string, closedPlan };
  }

  it('inside the window (7 Dec, salary day + 6) the closed cycle is worked out again', async () => {
    const { u, statementId, closedPlan } = await lateStatementSpend();
    h.clock.set('2026-12-07T12:00:00.000Z'); // 7 Dec 17:30 IST, the window's last day
    await u.renew();
    expectContract(
      await u.as('DELETE', `/statements/${statementId}/data`),
      deleteStatementData,
      204,
    );
    const after = await closedSummary(u.id);
    expect(after).toMatchObject({ updatedWithLateEntries: true, spentPaise: 0 });
    expect((after.actuals as { byCategory: Record<string, number> }).byCategory.shopping ?? 0).toBe(
      0,
    );
    // The closed plan's D5 is back where salary day left it.
    const planAfter = await novPlan(u.id);
    expect({
      rollSpentPaise: planAfter.rollSpentPaise,
      rollClosingPaise: planAfter.rollClosingPaise,
      rollExcessPaise: planAfter.rollExcessPaise,
    }).toEqual({
      rollSpentPaise: closedPlan.rollSpentPaise,
      rollClosingPaise: closedPlan.rollClosingPaise,
      rollExcessPaise: closedPlan.rollExcessPaise,
    });
    const read = await u.as('GET', '/insights/monthly-read?cycle=2026-11-01');
    expect(read.body.updatedWithLateEntries).toBe(true);
  });

  it('after the window (8 Dec) the closed cycle stays final; only the live balance moves', async () => {
    const { u, statementId } = await lateStatementSpend();
    h.clock.set('2026-12-08T04:30:00.000Z'); // 8 Dec 10:00 IST: the window has shut
    await u.renew();
    const summaryBefore = await closedSummary(u.id);
    const planBefore = await novPlan(u.id);
    const balanceBefore = await balance(u);

    expectContract(
      await u.as('DELETE', `/statements/${statementId}/data`),
      deleteStatementData,
      204,
    );
    expect(await closedSummary(u.id)).toEqual(summaryBefore);
    expect(await novPlan(u.id)).toEqual(planBefore);
    expect(await balance(u)).toBe(balanceBefore + rs(700));
  });
});

describe('the same statement twice, or two that overlap (PRD §6.15; statement-parser.md)', () => {
  const spend = (date: string, rupees: number) => ({
    date,
    amountPaise: rs(rupees),
    category: 'food' as const,
    note: '',
  });
  const marks = (body: { thisCycleDebits: { date: string; likelyDuplicate: boolean }[] }) =>
    body.thisCycleDebits.map((d) => [d.date, d.likelyDuplicate]);
  const liveSpends = (userId: string) =>
    h.db
      .select({ on: schema.entries.entryDate, amount: schema.entries.amountPaise })
      .from(schema.entries)
      .where(and(eq(schema.entries.userId, userId), eq(schema.entries.deleted, false)));

  async function applied(u: Uploader, id: string, spends: ReturnType<typeof spend>[]) {
    const res = await u.as('POST', `/statements/${id}/apply`, { bills: [], spends });
    expectContract(res, applyStatement, 200);
    return res.body;
  }

  it('a second upload is a statement of its own, with the spends already added marked', async () => {
    const u = await tracked();
    const first = await parsedStatement(u);
    expect(marks(first)).toEqual([
      ['2026-12-02', false],
      ['2026-12-04', false],
    ]);
    await applied(u, first.statementId, [spend('2026-12-02', 1_200), spend('2026-12-04', 300)]);

    const second = await parsedStatement(u);
    expect(second.statementId).not.toBe(first.statementId);
    expect(marks(second)).toEqual([
      ['2026-12-02', true],
      ['2026-12-04', true],
    ]);
    // The review leaves likely duplicates unticked, so applying it as offered adds nothing.
    await applied(u, second.statementId, []);
    expect(await liveSpends(u.id)).toHaveLength(2);
    expect((await statementRows(u.id)).map((r) => r.status)).toEqual(['applied', 'applied']);
  });

  it('of two overlapping statements, only the rows the first one added are marked', async () => {
    const u = await tracked();
    const first = await parsedStatement(u);
    await applied(u, first.statementId, [spend('2026-12-02', 1_200)]); // the ride was left unticked

    const overlap = parsed();
    reply = () => ({
      status: 200,
      body: parsed({
        period: { from: '2026-09-05', to: '2026-12-06' },
        months_covered: 3,
        transactions: [...overlap.transactions, txn('2026-12-03', 1_201), txn('2026-12-06', 1_200)],
      }),
    });
    expect(marks(await parsedStatement(u))).toEqual([
      ['2026-12-02', true],
      ['2026-12-04', false],
      ['2026-12-03', false], // a rupee more, the day after
      ['2026-12-06', false], // the same amount, four days later
    ]);
  });

  it('a spend deleted with its statement is offered again, unmarked', async () => {
    const u = await tracked();
    const first = await parsedStatement(u);
    await applied(u, first.statementId, [spend('2026-12-02', 1_200)]);
    const gone = await u.as('DELETE', `/statements/${first.statementId}/data`);
    expect(gone.status).toBe(204);
    expect(marks(await parsedStatement(u))).toEqual([
      ['2026-12-02', false],
      ['2026-12-04', false],
    ]);
  });

  it('two equal payments on one day are both offered', async () => {
    const u = await tracked();
    reply = () => ({
      status: 200,
      body: parsed({ transactions: [txn('2026-12-02', 40), txn('2026-12-02', 40)] }),
    });
    expect(marks(await parsedStatement(u))).toEqual([
      ['2026-12-02', false],
      ['2026-12-02', false],
    ]);
  });
});
