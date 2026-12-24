import { createDb, schema } from '@paisaroll/db';
import { eq, sql } from 'drizzle-orm';
import { TransactionRollbackError } from 'drizzle-orm/errors';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, inject, it, vi } from 'vitest';
import type { Db } from '../../../src/core/db';
import { buildJobDeps } from '../../../src/core/deps';
import { generateCheckins } from '../../../src/modules/checkins';
import { expireCoins } from '../../../src/modules/coins';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import { seedHistory } from '../../../src/modules/loadtest/history';
import {
  dispatchDue,
  scheduleBillReminders,
  scheduleCheckinPushes,
  scheduleCoinExpiryPushes,
  scheduleDailyNudges,
  scheduleFreezePushes,
  scheduleMoneyTypePushes,
  scheduleNotification,
  scheduleSalaryDayPushes,
} from '../../../src/modules/notifications';
import { TestPushSender } from '../../../src/modules/notifications/push';
import { eraseWithdrawnAnalytics, requestDeletion } from '../../../src/modules/privacy';
import { eraseDueAccounts } from '../../../src/modules/privacy/erasure';
import { startExport } from '../../../src/modules/privacy/export-service';
import { closeAllStreaks } from '../../../src/modules/streaks';
import { testJobsConfig } from '../../support/config';
import { FakeExportStore } from '../../support/export-store';
import { DOC_VERSION, useHarness } from '../../support/harness';
import { newUser, takeQuiz } from './helpers';

/**
 * A job's process is killed again and again, each time a little further on, and started again each
 * time. A killed process says nothing more to the database or to anyone else, and its open
 * transaction is undone. job-overlap.test.ts has the other two cases: two runs at once, and a run
 * whose writes fail while the process lives.
 */
const h = useHarness();
type Deps = typeof h.deps;

/** A process with its own connections that is killed at its `last` statement. */
function mortal(last: number, dies: 'before it' | 'after it') {
  const name = `mortal-${randomUUID()}`;
  const { db, pool } = createDb({
    connectionString: inject('databaseUrl'),
    max: 2,
    application_name: name,
  });
  let statements = 0;
  let dead = false;
  const cut: (() => void)[] = [];
  let died = () => {};
  const death = new Promise<void>((resolve) => (died = resolve));
  const die = () => {
    dead = true;
    for (const f of cut) f();
    died();
  };
  const gone = () => Object.assign(new Error('the process was killed'), { code: 'KILLED' });
  pool.on('error', () => {});
  pool.on('connect', (client) => {
    client.on('error', () => {});
    const { stream } = (client as unknown as { connection: { stream: { destroy(): void } } })
      .connection;
    if (dead) stream.destroy(); // it was still connecting when the process was killed
    cut.push(() => stream.destroy());
    const query = client.query.bind(client) as (...args: unknown[]) => unknown;
    client.query = ((...args: unknown[]) => {
      const done = args.at(-1);
      const run = async () => {
        if (dead) throw gone();
        statements += 1;
        const mine = statements === last;
        if (mine && dies === 'before it') die();
        if (dead) throw gone();
        const result = await query(...(typeof done === 'function' ? args.slice(0, -1) : args));
        if (mine) die();
        if (dead) throw gone();
        return result;
      };
      if (typeof done !== 'function') return run();
      run().then(
        (r) => done(null, r),
        (e: unknown) => done(e),
      );
      return undefined;
    }) as typeof client.query;
  });
  return {
    db,
    die,
    isDead: () => dead,
    /** What a killed process would do to the outside world never happens. */
    alive: <A extends unknown[], R>(f: (...args: A) => Promise<R>) => {
      return async (...args: A) => {
        if (dead) throw gone();
        return f(...args);
      };
    },
    /** The job, until it ends or is killed: a dead process waits for nothing. */
    run: async (job: () => Promise<unknown>) => {
      const work = job();
      await Promise.race([death, work]);
      work.catch(() => {});
      if (!dead) return pool.end();
      // The database undoes the open transactions once it sees the connections are gone.
      await vi.waitFor(async () => {
        const { rows } = await h.pool.query(
          'select 1 from pg_stat_activity where application_name = $1',
          [name],
        );
        expect(rows).toEqual([]);
      });
    },
  };
}
type Process = ReturnType<typeof mortal>;

/** Kills the job at statement 2, 4, 7, 11 and so on, until a run gets to its end. */
async function crashLoop(
  run: (process: Process) => Promise<unknown>,
  afterEachCrash: () => Promise<void> = () => Promise.resolve(),
) {
  let crashes = 0;
  for (let last = 2, step = 2; ; last += step, step += 1) {
    expect(crashes, 'the job never finishes').toBeLessThan(80);
    const process = mortal(last, crashes % 2 === 0 ? 'before it' : 'after it');
    await process.run(() => run(process));
    if (!process.isDead()) return crashes;
    crashes += 1;
    await afterEachCrash();
  }
}

interface Job {
  name: string;
  at: string;
  run: (deps: Deps) => Promise<unknown>;
}
/** The handlers in src/jobs. `notifications-dispatch` and `privacy-requests` are below. */
const JOBS: Job[] = [
  { name: 'salary-credit', at: '2027-01-01T00:05:00+05:30', run: creditSalaries },
  {
    name: 'cycle-close',
    at: '2027-01-01T00:10:00+05:30',
    run: async (d) => [await closeCycles(d), await scheduleSalaryDayPushes(d)],
  },
  {
    name: 'coins',
    at: '2027-01-01T01:00:00+05:30',
    run: async (d) => [
      await closeAllStreaks(d),
      await scheduleFreezePushes(d),
      await scheduleMoneyTypePushes(d),
    ],
  },
  {
    name: 'coin-expiry',
    at: '2027-10-15T02:00:00+05:30',
    run: async (d) => [await expireCoins(d), await scheduleCoinExpiryPushes(d)],
  },
  { name: 'bill-reminders', at: '2027-01-02T10:00:00+05:30', run: scheduleBillReminders },
  { name: 'nudges', at: '2027-01-02T21:00:00+05:30', run: scheduleDailyNudges },
  {
    name: 'weekly-checkin',
    at: '2027-01-03T19:00:00+05:30',
    run: async (d) => [await generateCheckins(d), await scheduleCheckinPushes(d)],
  },
];

/** Every row these jobs could write, without the ids and sequence numbers no two runs share. */
async function everything(db: Db) {
  const out: string[] = [];
  for (const table of [
    schema.trackerProfiles,
    schema.entries,
    schema.monthlyPlans,
    schema.monthlySummaries,
    schema.assessments,
    schema.coinLedger,
    schema.userBadges,
    schema.streaks,
    schema.streakDays,
    schema.streakFreezes,
    schema.weeklyCheckins,
    schema.notifications,
  ]) {
    const { rows } = await db.execute<{ row: string }>(
      sql`select tableoid::regclass::text || ' '
        || (to_jsonb(t) - array['id', 'assessment_id', 'change_seq'])::text as row
        from ${table} t order by 1`,
    );
    out.push(...rows.map((r) => r.row));
  }
  return out;
}

/** What one clean run leaves, then undone. */
async function afterOneRun(job: Job) {
  let rows: string[] = [];
  await h.db
    .transaction(async (tx) => {
      const db = tx as unknown as Db;
      await job.run({ ...h.deps, db });
      rows = await everything(db);
      tx.rollback();
    })
    .catch((err: unknown) => {
      if (!(err instanceof TransactionRollbackError)) throw err;
    });
  return rows;
}

describe.each(JOBS)('$name', (job) => {
  it('killed over and over, it ends as one clean run does', async () => {
    h.clock.set('2026-12-31T22:00:00+05:30');
    await seedHistory(h.deps, { users: 8, seed: 3, salaryDay: 1 });
    h.clock.set(job.at);
    const before = await everything(h.db);
    const expected = await afterOneRun(job);
    expect(expected).not.toEqual(before); // the job has something to do here

    const allowed = new Set([...before, ...expected]);
    const crashes = await crashLoop(
      (p) => job.run({ ...h.deps, db: p.db }),
      async () => {
        // Nothing in between: every row is as it was, or as a clean run leaves it.
        expect((await everything(h.db)).filter((row) => !allowed.has(row))).toEqual([]);
      },
    );
    expect(crashes).toBeGreaterThan(3);
    expect(await everything(h.db)).toEqual(expected);
  });
});

function jobDeps(db: Db, extra: Partial<Parameters<typeof buildJobDeps>[0]> = {}) {
  return buildJobDeps({
    config: testJobsConfig(),
    db,
    logger: h.deps.logger,
    clock: h.clock,
    smsSender: h.deps.smsSender,
    ...extra,
  });
}
async function audited(action: string) {
  const rows = await h.db.select().from(schema.auditLog).where(eq(schema.auditLog.action, action));
  return rows.length;
}

describe('notifications-dispatch', () => {
  /** Members with reminders on, a phone, and one push due now. */
  async function due(n: number) {
    const tokens: string[] = [];
    for (let i = 0; i < n; i += 1) {
      const u = await newUser(h);
      await u.as('PUT', '/consents/reminders', { status: 'granted', documentVersion: DOC_VERSION });
      const expoPushToken = `ExponentPushToken[${randomUUID()}]`;
      expect((await u.as('PUT', '/devices/push-token', { expoPushToken })).status).toBe(204);
      tokens.push(expoPushToken);
      const at = h.clock.now();
      await scheduleNotification(h.db, {
        userId: u.id,
        kind: 'N18',
        dedupeKey: 'N18:friend',
        scheduledFor: at,
        at,
      });
    }
    return tokens.sort();
  }
  const statuses = async () =>
    (await h.db.select().from(schema.notifications)).map((n) => n.status).sort();

  it('killed over and over, it sends no push twice and leaves none waiting', async () => {
    const tokens = await due(6);
    const push = new TestPushSender('test');
    const crashes = await crashLoop((p) =>
      dispatchDue({
        ...jobDeps(p.db),
        push: { send: p.alive(push.send.bind(push)), receipts: push.receipts.bind(push) },
      }),
    );
    expect(crashes).toBeGreaterThan(3);
    const sent = push.sent.map((m) => m.to);
    expect(new Set(sent).size).toBe(sent.length);
    expect(tokens).toEqual(expect.arrayContaining(sent));
    expect(await statuses()).toEqual(tokens.map(() => 'sent'));
  });

  it('killed once the push service has the message, it never sends it again', async () => {
    const tokens = await due(3);
    const push = new TestPushSender('test');
    // Each process sends one push and dies before it hears the answer.
    for (let i = 0; i < 3; i += 1) {
      const p = mortal(Infinity, 'after it');
      const send = p.alive(async (messages: Parameters<typeof push.send>[0]) => {
        const tickets = await push.send(messages);
        p.die();
        return tickets;
      });
      await p.run(() =>
        dispatchDue({ ...jobDeps(p.db), push: { send, receipts: push.receipts.bind(push) } }),
      );
      expect(p.isDead()).toBe(true);
      expect(push.sent).toHaveLength(i + 1);
    }
    await dispatchDue({ ...jobDeps(h.db), push });
    expect(push.sent.map((m) => m.to).sort()).toEqual(tokens);
  });
});

describe('privacy-requests', () => {
  const store = new FakeExportStore();
  beforeEach(() => {
    store.objects.clear();
    store.deleted.length = 0;
  });

  it('killed over and over, it erases each due account once and whole', async () => {
    const users = [await newUser(h), await newUser(h), await newUser(h)];
    const other = await newUser(h);
    for (const u of [...users, other]) await takeQuiz(u);
    for (const u of users) await requestDeletion(h.deps, u.id, 'under_18');
    h.clock.advance(31 * 86_400_000);
    const left = async () => {
      const profiles = await h.db.select().from(schema.financialProfiles);
      const rows = await h.db.select().from(schema.users);
      return users.map((u) => ({
        erased: rows.find((r) => r.id === u.id)!.status === 'deleted',
        profile: profiles.some((p) => p.userId === u.id),
      }));
    };
    const crashes = await crashLoop(
      (p) => eraseDueAccounts(jobDeps(p.db, { analyticsEraser: p.alive(async () => {}) })),
      async () => {
        for (const u of await left()) expect(u.profile).toBe(!u.erased); // all of it or none
      },
    );
    expect(crashes).toBeGreaterThan(3);
    expect(await left()).toEqual(users.map(() => ({ erased: true, profile: false })));
    expect(await audited('privacy.deletion_completed')).toBe(users.length);
    const markers = await h.db.select().from(schema.fraudMarkers);
    expect(markers.filter((m) => m.kind === 'phone')).toHaveLength(users.length);
    // The member who asked for nothing is untouched.
    const profiles = await h.db.select().from(schema.financialProfiles);
    expect(profiles.map((p) => p.userId)).toEqual([other.id]);
  });

  it('killed over and over, it makes each export ready once, and no notice comes twice', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const u = await newUser(h);
      const row = await h.db.transaction((tx) =>
        startExport(tx, u.id, { at: h.clock.now(), requestId: null }),
      );
      ids.push(row.id);
    }
    const notices: string[] = [];
    const crashes = await crashLoop(async (p) => {
      // A new process has none of the last one's memory (which exports it was building).
      vi.resetModules();
      const fresh = await import('../../../src/modules/privacy/export-service');
      return fresh.runExports(
        jobDeps(p.db, {
          exportStore: {
            put: p.alive(store.put.bind(store)),
            delete: p.alive(store.delete.bind(store)),
            signedUrl: store.signedUrl.bind(store),
          },
          exportReadyNotice: p.alive(async (_: string, id: string) => {
            notices.push(id);
          }),
        }),
      );
    });
    expect(crashes).toBeGreaterThan(3);
    const rows = await h.db.select().from(schema.privacyRequests);
    expect(rows.map((r) => r.status)).toEqual(ids.map(() => 'ready'));
    expect(await audited('privacy.export_ready')).toBe(ids.length);
    expect([...store.objects.keys()].sort()).toEqual(ids.map((id) => `${id}.json`).sort());
    expect(new Set(notices).size).toBe(notices.length);
  });

  it('killed over and over, it deletes withdrawn analytics and records each once', async () => {
    const users = [await newUser(h), await newUser(h), await newUser(h)];
    for (const u of users) {
      for (const status of ['granted', 'withdrawn']) {
        h.clock.advance(1_000);
        await u.as('PUT', '/consents/analytics', { status, documentVersion: DOC_VERSION });
      }
    }
    const asked = new Set<string>();
    const crashes = await crashLoop((p) =>
      eraseWithdrawnAnalytics(
        jobDeps(p.db, {
          analyticsEraser: p.alive(async (id: string) => {
            asked.add(id); // asking twice deletes nothing more
          }),
        }),
      ),
    );
    expect(crashes).toBeGreaterThan(2);
    expect([...asked].sort()).toEqual(users.map((u) => u.id).sort());
    expect(await audited('analytics.erased')).toBe(users.length);
  });
});
