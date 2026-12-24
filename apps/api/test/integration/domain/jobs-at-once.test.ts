import { randomUUID } from 'node:crypto';
import { schema } from '@paisaroll/db';
import { eq, sql } from 'drizzle-orm';
import { TransactionRollbackError } from 'drizzle-orm/errors';
import { describe, expect, it } from 'vitest';
import type { Db } from '../../../src/core/db';
import { buildJobDeps } from '../../../src/core/deps';
import { generateCheckins } from '../../../src/modules/checkins';
import { expireCoins } from '../../../src/modules/coins';
import { creditSalaries } from '../../../src/modules/cycle-close';
import { seedHistory } from '../../../src/modules/loadtest/history';
import {
  dispatchDue,
  scheduleBillReminders,
  scheduleCheckinPushes,
  scheduleCoinExpiryPushes,
  scheduleDailyNudges,
  scheduleFreezePushes,
  scheduleNotification,
} from '../../../src/modules/notifications';
import { TestPushSender } from '../../../src/modules/notifications/push';
import { testJobsConfig } from '../../support/config';
import { DOC_VERSION, useHarness } from '../../support/harness';
import { newUser } from './helpers';

// The jobs of cycle-close-batch.test.ts have their own; these are the other per-user ones
// (docs/qa/load-and-performance.md).
const h = useHarness();

describe('the per-user jobs with several users at once', () => {
  /** Every row they could write, without what no two runs share. */
  async function written(db: Db) {
    const out: string[][] = [];
    for (const table of [
      schema.trackerProfiles,
      schema.entries,
      schema.coinLedger,
      schema.weeklyCheckins,
      schema.notifications,
    ]) {
      const { rows } = await db.execute<{ row: string }>(
        sql`select (to_jsonb(t) - '{id,change_seq}'::text[])::text as row from ${table} t order by 1`,
      );
      out.push(rows.map((r) => r.row));
    }
    return out;
  }

  /** Each job once, at a time it has something to do. */
  async function runAll(db: Db, atOnce?: number) {
    const deps = { ...h.deps, db };
    const at = (time: string) => h.clock.set(`${time}:00+05:30`);
    at('2026-12-27T19:00');
    const checkins = await generateCheckins(deps, atOnce);
    const checkinPushes = await scheduleCheckinPushes(deps, atOnce);
    at('2026-12-31T21:00');
    const nudges = await scheduleDailyNudges(deps, atOnce);
    at('2027-01-01T00:05');
    const salaries = await creditSalaries(deps, atOnce);
    const freezes = await scheduleFreezePushes(deps, atOnce);
    at('2027-01-04T10:00');
    const bills = await scheduleBillReminders(deps, atOnce);
    at('2027-11-18T02:00');
    const expired = await expireCoins(deps, atOnce);
    const expiring = await scheduleCoinExpiryPushes(deps, atOnce);
    const summary = {
      checkins,
      checkinPushes,
      nudges,
      salaries,
      freezes,
      bills,
      expired,
      expiring,
    };
    return { summary, rows: await written(db) };
  }

  it('leaves exactly the same rows as one user at a time', async () => {
    h.clock.set('2026-12-20T12:00:00+05:30');
    await seedHistory(h.deps, { users: 12, seed: 5, salaryDay: 1 });
    await h.db.execute(sql`
      insert into streak_days (user_id, day, outcome, closed_at)
      select id, '2026-12-31', 'frozen', now() from users on conflict do nothing`);

    let single: Awaited<ReturnType<typeof runAll>> | undefined;
    await h.db
      .transaction(async (tx) => {
        single = await runAll(tx as unknown as Db);
        tx.rollback();
      })
      .catch((err: unknown) => {
        if (!(err instanceof TransactionRollbackError)) throw err;
      });
    const several = await runAll(h.db, 4);
    expect(several).toEqual(single);
    // Each had something to do.
    const { checkins, checkinPushes, nudges, salaries, freezes, bills, expired, expiring } =
      several.summary;
    for (const n of [
      checkins.created,
      checkinPushes.scheduled,
      nudges.scheduled,
      salaries.credited + salaries.skipped,
      freezes.scheduled,
      bills.scheduled,
      expired.expired,
      expiring.scheduled,
    ])
      expect(n).toBeGreaterThan(0);
  });
});

describe('coin-expiry', () => {
  it('takes only users with something left to expire, not everybody who ever had', async () => {
    h.clock.set('2026-12-10T12:00:00+05:30');
    const { id: userId } = await newUser(h);
    await h.db.insert(schema.coinLedger).values({
      userId,
      type: 'earn',
      reason: 'tracker_setup',
      coins: 50,
      on: '2025-12-20',
      expiresOn: '2026-12-20',
    });
    h.clock.set('2026-12-20T02:00:00+05:30');
    expect(await expireCoins(h.deps)).toMatchObject({ users: 1, expired: 1 });
    h.clock.set('2026-12-21T02:00:00+05:30');
    expect(await expireCoins(h.deps)).toEqual({ users: 0, expired: 0 });
  });
});

describe('the dispatcher with several users at once', () => {
  /** Users with a phone that can be reached, each with one push due now. */
  async function due(users: number) {
    const ids: string[] = [];
    for (let i = 0; i < users; i++) {
      const u = await newUser(h);
      await u.as('PUT', '/consents/reminders', { status: 'granted', documentVersion: DOC_VERSION });
      await u.as('PUT', '/devices/push-token', {
        expoPushToken: `ExponentPushToken[${randomUUID()}]`,
      });
      const row = await scheduleNotification(h.db, {
        userId: u.id,
        kind: 'N18',
        dedupeKey: 'N18:at-once',
        scheduledFor: h.clock.now(),
        at: h.clock.now(),
      });
      ids.push(row!.id);
    }
    return ids;
  }

  /** The dispatcher's deps, with `onSend` run before each answer of the push service. */
  function withPush(onSend: () => unknown) {
    const push = new TestPushSender('test');
    const send = push.send.bind(push);
    push.send = async (messages) => {
      await onSend();
      return send(messages);
    };
    const deps = buildJobDeps({
      config: testJobsConfig(),
      db: h.db,
      logger: h.deps.logger,
      clock: h.clock,
      smsSender: h.deps.smsSender,
    });
    return { ...deps, push };
  }

  it('sends to others while the push service answers, never to more than asked, each once', async () => {
    h.clock.set('2026-12-10T12:00:00+05:30');
    const ids = await due(7);
    let going = 0;
    let most = 0;
    const deps = withPush(async () => {
      most = Math.max(most, ++going);
      await new Promise((done) => setTimeout(done, 200));
      going -= 1;
    });
    expect(await dispatchDue(deps, 3)).toMatchObject({ sent: 7, failed: 0 });
    expect(most).toBe(3);
    expect(deps.push.sent).toHaveLength(7);
    const rows = await h.db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.status, 'sent'));
    expect(rows.map((r) => r.id).sort()).toEqual(ids.sort());
  });

  it('stops at 22:00 when a run lasts into quiet hours', async () => {
    h.clock.set('2026-12-10T21:55:00+05:30');
    await due(2);
    const deps = withPush(() => h.clock.set('2026-12-10T22:01:00+05:30'));
    expect(await dispatchDue(deps)).toMatchObject({ sent: 1, waiting: 1 });
  });
});
