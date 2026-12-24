import { schema } from '@paisaroll/db';
import { and, asc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { closeCycles } from '../../src/modules/cycle-close';
import { useAdminHarness } from '../support/admin-harness';
import { statementsOf } from '../support/query-count';
import { newUser, rs, setUpTracker, takeQuiz, type User } from './domain/helpers';

// A request that takes a list must not send a query for each item of it. Each case runs the same
// request with a short list and a long one: both cost the same number of queries.
const h = useAdminHarness();

async function tracked() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  return u;
}

const ledger = (userId: string) =>
  h.db
    .select()
    .from(schema.coinLedger)
    .where(eq(schema.coinLedger.userId, userId))
    .orderBy(asc(schema.coinLedger.createdAt));

/** An earn for `day` (for a no-spend day, or a goal's reward), as the ledger keeps it. */
const earned = (
  userId: string,
  reason: 'no_spend_day' | 'goal_milestone',
  on: string,
  awardKey: string,
  ref: string | null = null,
) => ({
  userId,
  type: 'earn' as const,
  reason,
  coins: 5,
  on,
  expiresOn: '2027-12-01',
  ref,
  awardKey,
  createdAt: new Date(`${on}T12:00:00.000Z`),
});

describe('applying a statement', () => {
  /** A parsed statement of theirs, ready to apply. */
  async function parsed(u: User) {
    const [consent] = await h.db
      .insert(schema.consents)
      .values({
        userId: u.id,
        type: 'statement_processing',
        status: 'granted',
        documentVersion: '2026-12-01',
      })
      .returning();
    const [row] = await h.db
      .insert(schema.statements)
      .values({
        userId: u.id,
        consentId: consent!.id,
        status: 'parsed',
        pattern: { billKeys: [] },
      })
      .returning();
    return row!.id;
  }
  const spendsOn = (days: string[]) =>
    days.map((date) => ({ date, amountPaise: rs(100), category: 'food' }));
  const apply = async (u: User, days: string[]) => {
    const id = await parsed(u);
    return statementsOf(h.pool, async () => {
      const res = await u.as('POST', `/statements/${id}/apply`, {
        bills: [],
        spends: spendsOn(days),
      });
      expect(res.status).toBe(200);
    });
  };

  it('clears every no-spend day its spends fall on at once', async () => {
    h.clock.set('2026-12-20T04:30:00.000Z');
    const marked = async (days: string[]) => {
      const u = await tracked();
      await h.db.insert(schema.noSpendDays).values(
        days.map((day) => ({
          id: randomUUID(),
          userId: u.id,
          day,
          occurredAtCorrected: h.clock.now(),
        })),
      );
      await h.db
        .insert(schema.coinLedger)
        .values(days.map((day) => earned(u.id, 'no_spend_day', day, `no_spend_day:${day}`)));
      return u;
    };
    const one = ['2026-12-02'];
    const many = ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
    const short = await apply(await marked(one), one);
    const u = await marked(many);
    const before = await ledger(u.id);
    const long = await apply(u, many);

    expect(long.length).toBe(short.length);
    const marks = await h.db
      .select()
      .from(schema.noSpendDays)
      .where(eq(schema.noSpendDays.userId, u.id));
    expect(marks.every((m) => m.cancelledAt !== null)).toBe(true);
    // Each day's coins are taken back from that day's own earn, once.
    const taken = (await ledger(u.id)).filter((r) => r.type === 'reverse');
    const earns = before.filter((r) => r.reason === 'no_spend_day');
    expect(taken.map((r) => [r.reversesId, r.coins, r.awardKey])).toEqual(
      earns.map((e) => [e.id, -5, `reversal:${e.id}`]),
    );
  });

  it('updates the cycle just closed once, however many of its days have a spend', async () => {
    const closedLastNight = async () => {
      h.clock.set('2026-11-10T04:30:00.000Z');
      const u = await tracked();
      h.clock.set('2026-11-30T18:40:00.000Z'); // 1 Dec 00:10 IST
      await closeCycles(h.deps);
      h.clock.set('2026-12-03T04:30:00.000Z');
      await u.renew();
      return u;
    };
    const short = await apply(await closedLastNight(), ['2026-11-30']);
    const u = await closedLastNight();
    const long = await apply(u, ['2026-11-26', '2026-11-27', '2026-11-28', '2026-11-30']);

    expect(long.length).toBe(short.length);
    const [summary] = await h.db
      .select()
      .from(schema.monthlySummaries)
      .where(eq(schema.monthlySummaries.userId, u.id));
    expect(summary).toMatchObject({ updatedWithLateEntries: true, spentPaise: rs(400) });
  });
});

describe('deleting a goal', () => {
  it('takes back all its recent rewards at once', async () => {
    const withRewards = async (n: number) => {
      const u = await tracked();
      const res = await u.as('POST', '/goals', {
        kind: 'custom',
        tile: 'new_phone',
        name: 'New phone',
        targetPaise: rs(4_000),
        targetDate: '2027-06-06',
      });
      expect(res.status).toBe(201);
      const goalId = res.body.id as string;
      const on = '2026-12-06';
      await h.db
        .insert(schema.coinLedger)
        .values(
          [25, 50, 75]
            .slice(0, n)
            .map((p) =>
              earned(u.id, 'goal_milestone', on, `goal_milestone:${goalId}:${p}`, `${goalId}:${p}`),
            ),
        );
      return { u, goalId };
    };
    const remove = ({ u, goalId }: Awaited<ReturnType<typeof withRewards>>) =>
      statementsOf(h.pool, async () => {
        expect((await u.as('DELETE', `/goals/${goalId}`)).status).toBe(204);
      });
    const short = await remove(await withRewards(1));
    const three = await withRewards(3);
    const long = await remove(three);
    expect(long.length).toBe(short.length);
    const taken = await h.db
      .select()
      .from(schema.coinLedger)
      .where(and(eq(schema.coinLedger.userId, three.u.id), eq(schema.coinLedger.type, 'reverse')));
    expect(taken.map((r) => r.coins)).toEqual([-5, -5, -5]);
  });
});

describe('admin', () => {
  it('counts the rewards of every referrer on the review list at once', async () => {
    const staff = await h.addStaff('support');
    const list = () =>
      statementsOf(h.pool, async () => {
        body = (await h.adminCall('GET', '/admin/referrals/review', { as: staff })).body;
      });
    let body: { items: { referrerMonthCount: number }[] };
    const hold = async (rewards: number) => {
      const referrer = await newUser(h);
      const friend = await newUser(h);
      await h.db.insert(schema.referrals).values({
        referrerId: referrer.id,
        friendId: friend.id,
        attribution: 'typed',
        status: 'pending_review',
        flags: ['attestation_failed'],
        createdAt: h.clock.now(),
      });
      h.clock.advance(1_000);
      for (let i = 0; i < rewards; i++)
        await h.db.insert(schema.coinLedger).values({
          ...earned(referrer.id, 'no_spend_day', '2026-12-02', `referral:${i}`),
          reason: 'referral',
          ref: randomUUID(),
        });
    };
    await hold(2);
    const one = await list();
    await hold(0);
    await hold(1);
    await hold(4);
    const four = await list();
    expect(four.length).toBe(one.length);
    expect(body!.items.map((i) => i.referrerMonthCount)).toEqual([2, 0, 1, 4]);
  });
});
