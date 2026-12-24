import { createDb, schema } from '@paisaroll/db';
import { eq, sql } from 'drizzle-orm';
import { TransactionRollbackError } from 'drizzle-orm/errors';
import { afterAll, afterEach, beforeEach, describe, expect, inject, it, vi } from 'vitest';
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
import { runExports, startExport } from '../../../src/modules/privacy/export-service';
import { closeAllStreaks } from '../../../src/modules/streaks';
import { testJobsConfig } from '../../support/config';
import { FakeExportStore } from '../../support/export-store';
import { DOC_VERSION, useHarness } from '../../support/harness';
import { newUser, takeQuiz } from './helpers';

// Cloud Scheduler can start a job twice, a slow run can meet the next one, and a run can be killed
// at its time limit. Whatever happens, the rows must end up as one clean run leaves them.
const h = useHarness();
/** A second process's own connections. */
const second = createDb({ connectionString: inject('databaseUrl'), max: 2 });
afterAll(() => second.pool.end());

type Deps = typeof h.deps;
interface Job {
  name: string;
  at: string;
  /** The last table a user's transaction writes, where a failure undoes the most. */
  lastTable: string;
  run: (deps: Deps) => Promise<unknown>;
}

/** The handlers in src/jobs, in the same order. `privacy-requests` and the sender are below. */
const JOBS: Job[] = [
  {
    name: 'salary-credit',
    at: '2027-01-01T00:05:00+05:30',
    lastTable: 'entries',
    run: creditSalaries,
  },
  {
    name: 'cycle-close',
    at: '2027-01-01T00:10:00+05:30',
    lastTable: 'monthly_summaries',
    run: async (d) => [await closeCycles(d), await scheduleSalaryDayPushes(d)],
  },
  {
    name: 'coins',
    at: '2027-01-01T01:00:00+05:30',
    lastTable: 'streaks',
    run: async (d) => [
      await closeAllStreaks(d),
      await scheduleFreezePushes(d),
      await scheduleMoneyTypePushes(d),
    ],
  },
  {
    name: 'coin-expiry',
    at: '2027-10-15T02:00:00+05:30',
    lastTable: 'coin_ledger',
    run: async (d) => [await expireCoins(d), await scheduleCoinExpiryPushes(d)],
  },
  {
    name: 'bill-reminders',
    at: '2027-01-02T10:00:00+05:30',
    lastTable: 'notifications',
    run: scheduleBillReminders,
  },
  {
    name: 'nudges',
    at: '2027-01-02T21:00:00+05:30',
    lastTable: 'notifications',
    run: scheduleDailyNudges,
  },
  {
    name: 'weekly-checkin',
    at: '2027-01-03T19:00:00+05:30',
    lastTable: 'weekly_checkins',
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
  let before: string[];
  let expected: string[];
  beforeEach(async () => {
    h.clock.set('2026-12-31T22:00:00+05:30');
    await seedHistory(h.deps, { users: 8, seed: 3, salaryDay: 1 });
    h.clock.set(job.at);
    before = await everything(h.db);
    expected = await afterOneRun(job);
    expect(expected).not.toEqual(before); // the job has something to do here
  });
  afterEach(() => h.pool.query('drop function if exists test_die cascade'));

  it('two runs at once leave what one leaves', async () => {
    await Promise.all([job.run(h.deps), job.run({ ...h.deps, db: second.db })]);
    expect(await everything(h.db)).toEqual(expected);
  });

  it('a run that dies halfway leaves no user half done, and the next run finishes', async () => {
    // From the middle user on, every transaction dies at its last table.
    await h.pool.query(`
      create function test_die() returns trigger language plpgsql as
        $$ begin raise exception 'killed'; end $$;
      create trigger test_die before insert or update on ${job.lastTable} for each row
        when (new.user_id >= (${`'${await middleUser()}'`})::uuid) execute function test_die();`);
    await job.run(h.deps);
    const halfway = await everything(h.db);
    // Every row is as it was or as a clean run leaves it: nothing in between.
    const allowed = new Set([...before, ...expected]);
    expect(halfway.filter((row) => !allowed.has(row))).toEqual([]);
    expect(halfway).not.toEqual(expected);

    await h.pool.query('drop function test_die cascade');
    await job.run(h.deps);
    expect(await everything(h.db)).toEqual(expected);
  });
});

describe('notifications-dispatch', () => {
  // A run that dies between saving and sending is in push-once.test.ts: that push is never resent.
  it('two runs at once send each push once', async () => {
    const users = [await newUser(h), await newUser(h), await newUser(h)];
    for (const u of users) {
      await u.as('PUT', '/consents/reminders', { status: 'granted', documentVersion: DOC_VERSION });
      const expoPushToken = `ExponentPushToken[${u.id}]`;
      expect((await u.as('PUT', '/devices/push-token', { expoPushToken })).status).toBe(204);
      const at = h.clock.now();
      await scheduleNotification(h.db, {
        userId: u.id,
        kind: 'N18',
        dedupeKey: 'N18:friend',
        scheduledFor: at,
        at,
      });
    }
    const push = new TestPushSender('test');
    const runs = await Promise.all(
      [h.db, second.db].map((db) => dispatchDue({ ...jobDeps(db), push })),
    );
    expect(push.sent.map((m) => m.to).sort()).toEqual(
      users.map((u) => `ExponentPushToken[${u.id}]`).sort(),
    );
    expect(runs.reduce((n, r) => n + r.sent, 0)).toBe(3);
  });
});

describe('privacy-requests', () => {
  const store = new FakeExportStore();
  beforeEach(() => store.objects.clear());

  it('two runs at once erase a due account once', async () => {
    const u = await newUser(h);
    await requestDeletion(h.deps, u.id, 'under_18');
    h.clock.advance(31 * 86_400_000);
    const eraser = vi.fn(async () => {});
    const runs = await Promise.all(
      [h.db, second.db].map((db) => eraseDueAccounts(jobDeps(db, { analyticsEraser: eraser }))),
    );
    expect(runs.map((r) => r.erased).sort()).toEqual([0, 1]);
    expect(eraser).toHaveBeenCalledTimes(1);
    expect(await audited('privacy.deletion_completed')).toBe(1);
  });

  it('an erasure that dies halfway erases nothing, and the next run finishes it', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await requestDeletion(h.deps, u.id, 'under_18');
    h.clock.advance(31 * 86_400_000);
    const profiles = () => h.db.select().from(schema.financialProfiles);
    // The audit row is the erasure's last write.
    await h.pool.query(`
      create function test_die() returns trigger language plpgsql as
        $$ begin raise exception 'killed'; end $$;
      create trigger test_die before insert on audit_log for each row execute function test_die();`);
    try {
      expect(await eraseDueAccounts(jobDeps(h.db))).toEqual({ erased: 0, failed: 1 });
      expect(await profiles()).toHaveLength(1);
    } finally {
      await h.pool.query('drop function test_die cascade');
    }
    expect(await eraseDueAccounts(jobDeps(h.db))).toEqual({ erased: 1, failed: 0 });
    expect(await profiles()).toHaveLength(0);
  });

  it('two runs at once make an export ready once, with one notice', async () => {
    const u = await newUser(h);
    await h.db.transaction((tx) => startExport(tx, u.id, { at: h.clock.now(), requestId: null }));
    // Another process has its own copy of the code, and of what it is building.
    vi.resetModules();
    const other = await import('../../../src/modules/privacy/export-service');
    const notice = vi.fn(async () => {});
    const extra = { exportStore: store, exportReadyNotice: notice };
    const runs = await Promise.all([
      runExports(jobDeps(h.db, extra)),
      other.runExports(jobDeps(second.db, extra)),
    ]);
    expect(runs.reduce((n, r) => n + r.built, 0)).toBe(1);
    expect(notice).toHaveBeenCalledTimes(1);
    expect(await audited('privacy.export_ready')).toBe(1);
    expect(store.objects.size).toBe(1);
  });

  it('two runs at once delete withdrawn analytics once', async () => {
    const u = await newUser(h);
    for (const status of ['granted', 'withdrawn']) {
      h.clock.advance(1_000);
      await u.as('PUT', '/consents/analytics', { status, documentVersion: DOC_VERSION });
    }
    const eraser = vi.fn(() => new Promise<void>((done) => setTimeout(done, 50)));
    const runs = await Promise.all(
      [h.db, second.db].map((db) =>
        eraseWithdrawnAnalytics(jobDeps(db, { analyticsEraser: eraser })),
      ),
    );
    expect(eraser).toHaveBeenCalledTimes(1);
    expect(runs.map((r) => r.erased).sort()).toEqual([0, 1]);
    expect(await audited('analytics.erased')).toBe(1);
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

async function middleUser() {
  const rows = await h.db.select({ id: schema.users.id }).from(schema.users);
  return rows.map((r) => r.id).sort()[4]!;
}
