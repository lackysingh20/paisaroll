import { applyStatement, deleteStatementData, listStatements } from '@paisaroll/contracts';
import { sql } from 'drizzle-orm';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { lockUser } from '../../../src/modules/tracker';
import { DOC_VERSION, expectContract, useHarness } from '../../support/harness';
import { nextPhone, rs, setUpTracker, takeQuiz } from './helpers';

/**
 * One statement's life: uploaded, parsed, reviewed, applied, deleted (PRD §6.13–6.15; consents
 * §4.9; retention.md §5). Every state against every action, and what a failure leaves behind.
 * The clock starts on 6 Dec 2026, 10:00 IST; the salary day is the 1st.
 */
const h = useHarness();

const PDF_MARK = 'ONLY-IN-THE-PDF-7731';
const PASSWORD = 'pan-ABCDE1234F';
const TRANSACTION = 'UPI-ONLY-IN-A-TRANSACTION';

const PARSED = {
  bank: 'HDFC',
  period: { from: '2026-06-05', to: '2026-12-04' },
  months_covered: 6,
  transactions: [
    {
      date: '2026-12-02',
      description_masked: TRANSACTION,
      amount_paise: rs(1_200),
      direction: 'debit',
      balance_paise: null,
      category: 'food',
      kind: 'spend',
      is_salary: false,
      bill_key: null,
    },
  ],
  salary: { amount_paise: rs(80_000), day_of_month: 1 },
  bills: [
    { key: 'b1', name: 'Airtel', amount_paise: rs(599), day_of_month: 12, category: 'bills' },
  ],
  pattern: {
    average_monthly_debit_paise: rs(32_000),
    monthly_totals: [{ month: '2026-11', debit_paise: rs(31_000), partial: false }],
    average_by_category: [{ category: 'food', amount_paise: rs(6_500) }],
    top_categories: [{ category: 'food', amount_paise: rs(6_400), percent: 20 }],
  },
  closing_balance_paise: rs(61_200),
  warnings: [],
};
const LOCKED = { code: 'password_incorrect', message: 'That password did not open the PDF.' };

let reply: { status: number; body: unknown };
let received = '';
let server: Server;
beforeAll(async () => {
  server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      received = Buffer.concat(chunks).toString('latin1');
      res.writeHead(reply.status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(reply.body));
    });
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  h.deps.config.statementParserUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((ok) => server.close(() => ok())));
beforeEach(async () => {
  reply = { status: 200, body: PARSED };
  await h.db.execute(
    sql`update app_config set "values" = "values" || ${JSON.stringify({
      'consent.statement_processing.version': DOC_VERSION,
    })}::jsonb`,
  );
});

async function member() {
  const s = await h.signIn(nextPhone());
  const token = s.tokens.accessToken;
  const as = (method: string, path: string, body?: unknown) =>
    h.call(method, path, { token, ...(body === undefined ? {} : { body }) });
  const u = { ...s, id: s.user.id, as, renew: () => Promise.resolve() };
  await takeQuiz(u); // salary ₹50,000
  await setUpTracker(u); // balance ₹50,000
  const upload = async () => {
    const form = new FormData();
    form.set('file', new Blob([`%PDF-1.7 ${PDF_MARK}`], { type: 'application/pdf' }), 'march.pdf');
    form.set('password', PASSWORD);
    form.set('consentDocumentVersion', DOC_VERSION);
    const res = await h.app.request('/statements', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'x-forwarded-for': '203.0.113.10, 35.191.0.1' },
      body: form,
    });
    return { status: res.status, body: (await res.json()) as { statementId: string } };
  };
  return { id: u.id, as, upload };
}
type Member = Awaited<ReturnType<typeof member>>;

/** Everything the review screen can tick. */
const EVERYTHING = {
  salary: { amountPaise: rs(80_000), dayOfMonth: 5 },
  bills: [{ key: 'b1', name: 'Airtel', amountPaise: rs(599), dayOfMonth: 12, category: 'bills' }],
  balancePaise: rs(61_200),
  spends: [{ date: '2026-12-02', amountPaise: rs(1_200), category: 'food' }],
};
const apply = (u: Member, id: string, body: unknown = EVERYTHING) =>
  u.as('POST', `/statements/${id}/apply`, body);
const remove = (u: Member, id: string) => u.as('DELETE', `/statements/${id}/data`);

/** Every row of every table, as text. */
async function database(except: readonly string[] = []) {
  const { rows } = await h.pool.query<{ t: string }>(
    `select tablename as t from pg_tables where schemaname = 'public' order by 1`,
  );
  const out: Record<string, string[]> = {};
  for (const { t } of rows)
    if (!except.includes(t))
      out[t] = (await h.pool.query<{ r: string }>(`select x::text as r from "${t}" x`)).rows
        .map((r) => r.r)
        .sort();
  return out;
}

async function inState(state: 'failed' | 'parsed' | 'applied' | 'data_deleted') {
  const u = await member();
  if (state === 'failed') reply = { status: 401, body: LOCKED };
  const res = await u.upload();
  expect(res.status).toBe(state === 'failed' ? 422 : 200);
  const list = await u.as('GET', '/statements');
  const id = list.body.statements[0].id as string;
  if (state === 'applied' || state === 'data_deleted')
    expect((await apply(u, id)).status).toBe(200);
  if (state === 'data_deleted') expect((await remove(u, id)).status).toBe(204);
  return { u, id };
}
const statusOf = async (u: Member) => {
  const res = await u.as('GET', '/statements');
  expectContract(res, listStatements, 200);
  return res.body.statements[0].status as string;
};

describe('every state against apply and delete', () => {
  it.each([
    ['failed', 404, 'not_found'],
    ['applied', 409, 'statement_already_applied'],
    ['data_deleted', 409, 'statement_already_applied'],
  ] as const)(
    'apply on a %s statement is refused with %i and changes nothing',
    async (s, n, code) => {
      const { u, id } = await inState(s);
      const before = await database();
      const res = await apply(u, id);
      expectContract(res, applyStatement, n);
      expect(res.body.error.code).toBe(code);
      expect(await database()).toEqual(before);
      expect(await statusOf(u)).toBe(s);
    },
  );

  it('apply on a parsed statement uses it', async () => {
    const { u, id } = await inState('parsed');
    const res = await apply(u, id);
    expectContract(res, applyStatement, 200);
    expect(res.body).toEqual({ salary: true, bills: 1, balance: true, spends: 1 });
    expect(await statusOf(u)).toBe('applied');
  });

  it.each(['failed', 'data_deleted'] as const)(
    'delete on a %s statement answers 204 and changes nothing',
    async (s) => {
      const { u, id } = await inState(s);
      const before = await database();
      expectContract(await remove(u, id), deleteStatementData, 204);
      expect(await database()).toEqual(before);
    },
  );

  it('delete before apply: nothing to take back, and it can no longer be used', async () => {
    const { u, id } = await inState('parsed');
    const before = await database(['statements']);
    expectContract(await remove(u, id), deleteStatementData, 204);
    expect(await database(['statements'])).toEqual(before);
    expect(await statusOf(u)).toBe('data_deleted');
    expect((await apply(u, id)).status).toBe(409);
  });
});

describe('a failure leaves nothing half-applied', () => {
  it.each([
    ['refused by the parser', { status: 401, body: LOCKED }, 422],
    ['the parser down', { status: 500, body: { code: 'internal_error', message: 'x' } }, 503],
    ['half an answer', { status: 200, body: { ...PARSED, pattern: undefined } }, 503],
  ])(
    'a parse that fails (%s) keeps the grant and the failed row, nothing else',
    async (_, r, status) => {
      const u = await member();
      // The upload's own records: the consent, its audit row, the day's count, the statement row.
      const own = ['statements', 'consents', 'audit_log', 'rate_limits'];
      const before = await database(own);
      reply = r;
      expect((await u.upload()).status).toBe(status);
      expect(await database(own)).toEqual(before);
      expect(await statusOf(u)).toBe('failed');
    },
  );

  it.each([
    ['a spend from a closed cycle', { spends: [{ ...EVERYTHING.spends[0], date: '2026-10-20' }] }],
    ['a spend dated tomorrow', { spends: [{ ...EVERYTHING.spends[0], date: '2026-12-07' }] }],
    ['a bill it never found', { bills: [{ ...EVERYTHING.bills[0], key: 'zz' }] }],
  ])('an apply refused for %s changes no salary, balance, bill or spend', async (_, bad) => {
    const { u, id } = await inState('parsed');
    const before = await database();
    const good = EVERYTHING.spends[0]!;
    const body = { ...EVERYTHING, ...bad };
    const res = await apply(u, id, { ...body, spends: [good, ...body.spends] });
    expectContract(res, applyStatement, 400);
    expect(await database()).toEqual(before);
    // And the member can put it right and use the statement.
    expect((await apply(u, id)).status).toBe(200);
  });
});

/** Runs `calls` so that they truly overlap: all are waiting on the member's lock before any goes on. */
async function together<T>(u: Member, calls: (() => Promise<T>)[]): Promise<T[]> {
  const { running } = await h.db.transaction(async (tx) => {
    await lockUser(tx, u.id);
    const running = calls.map((c) => c());
    await vi.waitFor(async () => {
      const { rows } = await h.pool.query<{ n: number }>(
        `select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock'`,
      );
      expect(rows[0]!.n).toBe(calls.length);
    }, 5_000);
    return { running };
  });
  return Promise.all(running);
}

describe('repeating a step is safe', () => {
  it('a second tap at the same moment: one is used, the other is told so, all once', async () => {
    const { u, id } = await inState('parsed');
    const both = await together(u, [() => apply(u, id), () => apply(u, id)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await u.as('GET', '/bills')).body.bills).toHaveLength(1);
    expect((await u.as('GET', '/entries')).body.changes).toHaveLength(1);
    expect((await u.as('GET', '/tracker/summary')).body.balancePaise).toBe(rs(61_200));
  });

  it('two deletes at the same moment take the spends back once', async () => {
    const { u, id } = await inState('applied');
    const both = await together(u, [() => remove(u, id), () => remove(u, id)]);
    expect(both.map((r) => r.status)).toEqual([204, 204]);
    expect((await u.as('GET', '/bills')).body.bills).toEqual([]);
    expect((await u.as('GET', '/tracker/summary')).body.spentPaise).toBe(0);
  });
});

describe('the PDF is never stored (retention.md §5)', () => {
  it.each([
    ['parsed', { status: 200, body: PARSED }],
    ['failed', { status: 401, body: LOCKED }],
  ])('%s: no table and no log holds the file, its name or the password', async (status, r) => {
    const u = await member();
    reply = r;
    await u.upload();
    // The parser did get them, so finding nothing below means nothing was kept.
    expect(received).toContain(PDF_MARK);
    expect(received).toContain(PASSWORD);
    const kept = JSON.stringify(await database()) + h.logs.lines.join('\n');
    for (const secret of [PDF_MARK, PASSWORD, 'march.pdf', TRANSACTION])
      expect(kept.includes(secret), secret).toBe(false);
    const { rows } = await h.pool.query(
      `select status, file_deleted_at is not null as gone from statements`,
    );
    expect(rows).toEqual([{ status, gone: true }]);
  });
});
