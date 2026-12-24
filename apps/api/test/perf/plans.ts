/**
 * Runs the hot paths of the real app on the scale database and records the plan of every query they
 * send, as EXPLAIN (ANALYZE, BUFFERS) with the real values (docs/qa/query-plans.md). Each plan is
 * taken inside a transaction that is rolled back, just before the query itself runs.
 *   PERF_DATABASE_URL=postgres://… node --import tsx test/perf/plans.ts [first member] > plans.json
 * The first member must be past the seed's templates, whose own rows lie together on disk. It is
 * different for each run on one database, because a run erases an account.
 */
import { schema } from '@paisaroll/db';
import { addDays } from '@paisaroll/engine';
import { eq, sql, TransactionRollbackError } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { purgeExpired, purgeKeptRecords, purgeLeftStaff } from '../../src/modules/privacy/purge';
import { eraseDueAccounts } from '../../src/modules/privacy/erasure';
import { runExports, startExport } from '../../src/modules/privacy/export-service';
import { closeCycle, salaryDayUsers } from '../../src/modules/cycle-close/service';
import { seedLoadUsers, seedPhone } from '../../src/modules/loadtest/seed';
import { getTrackerRow, istToday, lockUser } from '../../src/modules/tracker';
import { connect, CYCLE_CLOSE_AT } from './connect';

interface Plan {
  flow: string;
  member: string;
  query: string;
  ms: number;
  plan: string[];
}
type Query = (...args: unknown[]) => Promise<{ rows: Record<string, string>[] }>;

const first = Number(process.argv[2] ?? 2_000);
const { db, pool, clock, deps, jobDeps, app } = connect();
const plans: Plan[] = [];
let flow = '';
let member = '';
/** Off while a script prepares data; `only` records the plan and skips the query itself. */
let mode: 'off' | 'record' | 'only' = 'off';
/** A query slower than this is recorded as unfinished, and skipped. */
const LIMIT_S = 60;

pool.on('connect', (acquired) => {
  const client = acquired as unknown as { query: Query };
  const send = client.query.bind(client);
  let inTransaction = false;
  let last: Promise<unknown> = Promise.resolve();
  const record = async (args: unknown[]) => {
    const q = args[0] as string | { text: string };
    const text = typeof q === 'string' ? q : q.text;
    if (/^\s*(begin|commit|rollback)/i.test(text)) {
      const result = await send(...args);
      inTransaction = /^\s*begin/i.test(text);
      return result;
    }
    if (mode === 'off' || !/^\s*(select|insert|update|delete|with)/i.test(text))
      return send(...args);
    const values = (Array.isArray(args[1]) ? args[1] : (q as { values?: unknown[] }).values) ?? [];
    await send(inTransaction ? 'savepoint perf' : 'begin');
    await send(`set local statement_timeout = '${LIMIT_S}s'`);
    let plan: string[];
    let ms = LIMIT_S * 1000;
    let finished = true;
    try {
      const { rows } = await send(`explain (analyze, buffers) ${text}`, values);
      plan = rows.map((r) => r['QUERY PLAN']!);
      ms = Number(/Execution Time: ([\d.]+)/.exec(plan.at(-1)!)![1]);
    } catch (err) {
      if ((err as { code?: string }).code !== '57014') throw err;
      finished = false;
      plan = [`Stopped after ${LIMIT_S} s.`];
    }
    await send(inTransaction ? 'rollback to savepoint perf' : 'rollback');
    if (!finished) {
      const { rows } = await send(`explain ${text}`, values);
      plan.push(...rows.map((r) => r['QUERY PLAN']!));
    }
    plans.push({ flow, member, query: text, ms, plan });
    if (mode === 'only' || !finished) {
      const none = { rows: [], rowCount: 0 };
      const done = args.at(-1); // the pool passes a callback outside a transaction
      if (typeof done === 'function') done(null, none);
      return none;
    }
    return send(...args);
  };
  // One at a time on a connection, as Postgres would run them.
  client.query = ((...args: unknown[]) => {
    const next = last.then(() => record(args));
    last = next.catch(() => undefined);
    return next;
  }) as Query;
});

async function recording(name: string, work: () => Promise<unknown>, how: typeof mode = 'record') {
  flow = name;
  mode = how;
  try {
    await work();
  } finally {
    mode = 'off';
  }
}

const HOME = [
  '/config',
  '/me',
  '/me/moments',
  '/profile/financial',
  '/tracker/profile',
  '/tracker/summary',
  '/plan/current',
  '/goals',
  '/bills',
  '/coins',
  '/streak',
  '/insights/today',
  '/insights/monthly-reads',
  '/checkins/current',
];
const INSIGHTS = [
  '/insights/summary',
  '/insights/daymap',
  '/insights/money-type',
  '/insights/report-card',
  '/insights/monthly-read',
  '/insights/year',
];

try {
  // Every 20 members hold every size: the 2nd logs about 60 spends a month, the 20th 250.
  const seeded = await seedLoadUsers(deps, first + 20);
  for (const [name, n] of [
    ['regular', first + 2],
    ['heavy', first + 20],
  ] as const) {
    member = name;
    const { accessToken, installId } = seeded[n - 1]!;
    const call = async (method: string, path: string, body?: unknown) => {
      const res = await app.request(path, {
        method,
        headers: {
          authorization: `Bearer ${accessToken}`,
          'x-forwarded-for': '203.0.113.10, 35.191.0.1',
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
      return (await res.json()) as Record<string, never>;
    };
    for (const path of HOME) await recording(`Home: GET ${path}`, () => call('GET', path));
    for (const path of INSIGHTS) await recording(`Insights: GET ${path}`, () => call('GET', path));

    let cursor = '';
    await recording('Entry list: GET /entries, first sync', async () => {
      cursor = (await call('GET', '/entries')).nextCursor ?? '';
    });
    await recording('Entry list: GET /entries, next page', () =>
      call('GET', `/entries?cursor=${encodeURIComponent(cursor)}`),
    );
    const { cycles } = (await call('GET', '/cycles')) as unknown as { cycles: { start: string }[] };
    const older = cycles.at(-1)!.start;
    await recording('Entry list: GET /cycles/{start}/entries', () =>
      call('GET', `/cycles/${older}/entries`),
    );
    const now = clock.now().toISOString();
    await recording('Entry list: POST /entries, one spend', () =>
      call('POST', '/entries', {
        deviceId: installId,
        clientTime: now,
        outboxOldestAgeSec: 0,
        events: [
          {
            eventId: randomUUID(),
            op: 'entry.create',
            entityId: randomUUID(),
            occurredAt: now,
            payload: {
              type: 'expense',
              amountPaise: 25_000,
              category: 'food',
              entryDate: istToday(clock),
              source: 'manual',
            },
          },
        ],
      }),
    );
    const [user] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.phoneHmac, deps.phoneHash(seedPhone(n))));
    await recording('Export: ask and build', async () => {
      await db.transaction((tx) => startExport(tx, user!.id, { at: clock.now(), requestId: null }));
      await runExports({
        ...jobDeps,
        exportStore: {
          put: async () => undefined,
          delete: async () => undefined,
          signedUrl: async () => '',
        } as never,
      });
    });
  }

  // The night after: one regular and one heavy member of the busiest salary day.
  clock.set(CYCLE_CLOSE_AT);
  const today = istToday(clock);
  let due: string[] = [];
  member = 'all';
  await recording('Cycle close: who is due', async () => {
    due = await salaryDayUsers(db, today);
  });
  const { rows: sizes } = await pool.query<{ user_id: string }>(
    `select user_id from entries where user_id = any($1) and entry_date >= $2
      group by user_id order by count(*)`,
    [due.slice(-500), addDays(today, -31)],
  );
  for (const [name, at] of [
    ['regular', Math.floor(sizes.length / 2)],
    ['heavy', sizes.length - 1],
  ] as const) {
    member = name;
    await recording('Cycle close: one member', () =>
      db
        .transaction(async (tx) => {
          const id = sizes[at]!.user_id;
          await lockUser(tx, id);
          await closeCycle(tx, deps, (await getTrackerRow(tx, id))!, today);
          tx.rollback();
        })
        .catch((e: Error) => {
          if (!(e instanceof TransactionRollbackError)) throw e;
        }),
    );
  }

  // The purges delete, so only their plans are taken.
  member = 'all';
  await recording('Purge: expired sign-in rows', () => purgeExpired(jobDeps), 'only');
  await recording('Purge: kept records', () => purgeKeptRecords(jobDeps), 'only');
  await recording('Purge: staff who left', () => purgeLeftStaff(jobDeps), 'only');
  const [leaving] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.phoneHmac, deps.phoneHash(seedPhone(first + 40))));
  await db.insert(schema.privacyRequests).values({
    userId: leaving!.id,
    kind: 'delete',
    status: 'scheduled',
    requestedAt: sql`now() - interval '40 years'`,
    dueAt: new Date(clock.now().getTime() - 1000),
  });
  member = 'heavy';
  await recording('Purge: erase one account', () => eraseDueAccounts(jobDeps));
  process.stdout.write(JSON.stringify(plans));
  console.warn(`${plans.length} plans`);
} catch (err) {
  console.error(flow, err);
  process.exit(1);
} finally {
  await pool.end();
}
