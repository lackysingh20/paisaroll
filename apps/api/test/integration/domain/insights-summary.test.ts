import { createGoal, getInsightsSummary, getTodayInsight } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import {
  assertNoScoreNames,
  insertEntry,
  newUser,
  rs,
  setUpTracker,
  takeQuiz,
  type User,
} from './helpers';

const h = useHarness();
const DAY = 86_400_000;
const SALARY = { salaryPaise: rs(50_000) };

/** 10:00 IST on a date, the harness's time of day. */
async function goTo(date: string, ...users: User[]) {
  h.clock.set(`${date}T04:30:00.000Z`);
  for (const u of users) await u.renew();
}

async function nextDay(...users: User[]) {
  h.clock.advance(DAY);
  for (const u of users) await u.renew();
}

const spend = (u: User, entryDate: string, rupees: number, category = 'food') =>
  insertEntry(h, u.id, {
    amountPaise: rs(rupees),
    entryDate,
    category: category as (typeof schema.category.enumValues)[number],
  });

async function summaryOf(u: User, cycle?: string) {
  const res = await u.as('GET', `/insights/summary${cycle ? `?cycle=${cycle}` : ''}`);
  expectContract(res, getInsightsSummary, 200);
  assertNoScoreNames(res.body);
  return res.body;
}

async function todayOf(u: User) {
  const res = await u.as('GET', '/insights/today');
  expectContract(res, getTodayInsight, 200);
  return res.body;
}

async function phoneGoal(u: User) {
  const res = await u.as('POST', '/goals', {
    kind: 'custom',
    tile: 'new_phone',
    name: 'New phone',
    targetPaise: rs(15_000),
    targetDate: '2027-06-06',
  });
  expectContract(res, createGoal, 201);
  return res.body;
}

/** 11 spends in 5 days: food ₹500 twice a day 6–10 Dec, and ₹3,000 of shopping on the 8th. */
async function decemberSpends(u: User) {
  for (const day of ['06', '07', '08', '09', '10']) {
    await spend(u, `2026-12-${day}`, 500);
    await spend(u, `2026-12-${day}`, 500);
  }
  await spend(u, '2026-12-08', 3_000, 'shopping');
}

describe('GET /insights/summary (PRD §8.2)', () => {
  it('needs the tracker, and reads only cycles since tracking started', async () => {
    const u = await newUser(h);
    const res = await u.as('GET', '/insights/summary');
    expectContract(res, getInsightsSummary, 404);
    expect(res.body.error.code).toBe('tracker_not_set_up');
    await setUpTracker(u, SALARY);
    expectContract(
      await u.as('GET', '/insights/summary?cycle=2026-11-01'),
      getInsightsSummary,
      404,
    );
    expectContract(await u.as('GET', '/insights/summary?cycle=soon'), getInsightsSummary, 400);
  });

  it('the skip path: actuals only, no Roll, no tiles under 10 spends, no change in cycle 1', async () => {
    const u = await newUser(h);
    await setUpTracker(u, SALARY);
    await spend(u, '2026-12-06', 1_200);
    const s = await summaryOf(u);
    expect(s).toMatchObject({
      cycle: { start: '2026-12-01', end: '2026-12-31' },
      spentPaise: rs(1_200),
      vsLastCycleBps: null,
      saved: { plannedPaise: null, depositedPaise: 0 },
      roll: null,
      tiles: [],
      goalTip: null,
      moneyType: { status: 'locked' },
    });
    expect(s.buckets.map((b: { bucket: string }) => b.bucket)).toEqual([
      'home_bills',
      'daily_needs',
      'family',
      'loans_emis',
      'lifestyle',
    ]);
    for (const b of s.buckets)
      expect(b).toMatchObject({ plannedPaise: null, health: 'unavailable' });
    expect(s.buckets[1]).toMatchObject({ bucket: 'daily_needs', actualPaise: rs(1_200) });
  });

  // Conflict-log 107 L3: a past month's Spends shows its Income, the server's own total for it.
  it("incomePaise: the cycle's income as the money card counts it, for this and a past cycle", async () => {
    const u = await newUser(h);
    await setUpTracker(u, SALARY);
    await spend(u, '2026-12-06', 1_200);
    await insertEntry(h, u.id, {
      type: 'income',
      amountPaise: rs(2_000),
      incomeKind: 'gift',
      entryDate: '2026-12-07',
    });
    // A refund with a category reduces that category's spend, so it isn't income.
    await insertEntry(h, u.id, {
      type: 'income',
      amountPaise: rs(300),
      incomeKind: 'refund',
      category: 'food',
      entryDate: '2026-12-08',
    });
    const card = await u.as('GET', '/tracker/summary');
    expect(card.status).toBe(200);
    expect((await summaryOf(u)).incomePaise).toBe(card.body.incomePaise);
    expect(card.body.incomePaise).toBe(rs(2_000));

    await goTo('2027-01-05', u);
    await insertEntry(h, u.id, {
      type: 'income',
      amountPaise: rs(500),
      incomeKind: 'gift',
      entryDate: '2027-01-02',
    });
    expect((await summaryOf(u, '2026-12-01')).incomePaise).toBe(rs(2_000));
    expect((await summaryOf(u)).incomePaise).toBe(rs(500));
  });

  it('with a plan: planned buckets, the Roll and planned saving', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u);
    await spend(u, '2026-12-06', 2_000);
    const s = await summaryOf(u);
    expect(s.buckets[1]).toMatchObject({
      bucket: 'daily_needs',
      plannedPaise: rs(6_000),
      actualPaise: rs(2_000),
      health: 'healthy',
    });
    expect(s.buckets[4]).toMatchObject({ bucket: 'lifestyle', plannedPaise: rs(5_000) });
    expect(s.saved.plannedPaise).toBe(rs(7_500 + 11_500));
    expect(s.roll).not.toBeNull();
    expect(s.roll.leftPaise).toBe(s.roll.availablePaise - s.roll.usedPaise);
    expect(s.roll.beyondRollPaise).toBe(0);
  });

  // Conflict-log 107 (orchestrator I1): "Add a few more spends" only under 10 spends; from 10 the
  // tiles are no longer locked, whether or not an insight applies.
  it('tilesLocked is true under 10 spends and false from the 10th', async () => {
    const u = await newUser(h);
    await setUpTracker(u, SALARY);
    for (let i = 0; i < 9; i += 1) await spend(u, '2026-12-06', 100);
    expect(await summaryOf(u)).toMatchObject({ tiles: [], tilesLocked: true });
    await spend(u, '2026-12-06', 100);
    expect(await summaryOf(u)).toMatchObject({ tilesLocked: false });
  });

  it('tiles from 10 spends, strongest first; the goal tip; never the same tiles two cycles running; IDOR', async () => {
    const u = await newUser(h);
    const other = await newUser(h);
    await takeQuiz(u); // salary ₹50,000
    await setUpTracker(u);
    await setUpTracker(other, SALARY);
    const goal = await phoneGoal(u);
    await decemberSpends(u);
    await goTo('2026-12-10', u, other);

    const dec = await summaryOf(u);
    // Food ₹5,000 = 3.0 days of work (strength 3); the 8th's ₹4,000 is 2.5× the average spend day.
    expect(dec.tiles).toEqual([
      {
        key: 'days_of_work',
        values: { category: 'food', tenths: 30 },
        filter: { category: 'food' },
      },
      { key: 'biggest_day', values: { date: '2026-12-08', spentPaise: rs(4_000) }, filter: null },
    ]);
    // Shopping is the top Lifestyle category: cut 2 typical ₹3,000 spends a week, capped at its spend.
    expect(dec.goalTip).toMatchObject({
      goalId: goal.id,
      category: 'shopping',
      typicalPaise: rs(3_000),
      perMonthPaise: rs(3_000),
    });
    expect(dec.goalTip.newDate < dec.goalTip.oldDate).toBe(true);

    const theirs = await summaryOf(other);
    expect(theirs).toMatchObject({ spentPaise: 0, tiles: [], goalTip: null });

    // January: ₹3,000 by the 10th against December's ₹8,000 by the 10th.
    for (const day of ['01', '02', '03', '04', '05']) {
      await spend(u, `2027-01-${day}`, 300);
      await spend(u, `2027-01-${day}`, 300);
    }
    await goTo('2027-01-10', u, other);
    const jan = await summaryOf(u);
    expect(jan.vsLastCycleBps).toBe(-6_250);
    // Days of work and biggest day were December's tiles: nothing else qualifies, so none.
    expect(jan.tiles).toEqual([]);
    expect(jan.goalTip).toBeNull(); // no Lifestyle spend this cycle

    // A closed cycle: its own tiles, no goal tip, and reading it records nothing.
    const closed = await summaryOf(u, '2026-12-01');
    expect(closed.tiles.map((t: { key: string }) => t.key)).toEqual([
      'days_of_work',
      'biggest_day',
    ]);
    expect(closed.goalTip).toBeNull();
    const rows = await h.db.select().from(schema.insightImpressions);
    expect(rows.every((r) => r.userId === u.id && r.shownOn === '2026-12-10')).toBe(true);
  });
});

describe('GET /insights/today (PRD §8.11)', () => {
  it('is null before the tracker is set up', async () => {
    const u = await newUser(h);
    expect(await todayOf(u)).toEqual({ day: '2026-12-06', insight: null });
  });

  it('early pool: one a day, the same all day, never yesterday’s, rested 7 days unless nothing else', async () => {
    const u = await newUser(h);
    await setUpTracker(u, SALARY); // the skip path, no goals, no bills: only days to salary
    const first = await todayOf(u);
    expect(first).toEqual({
      day: '2026-12-06',
      insight: { key: 'days_to_salary', values: { n: 26 }, filter: null },
    });
    expect(await todayOf(u)).toEqual(first);
    await nextDay(u);
    expect(await todayOf(u)).toEqual({ day: '2026-12-07', insight: null });
    await nextDay(u);
    // Still resting, but nothing else is left and it wasn't yesterday's.
    expect((await todayOf(u)).insight).toEqual({
      key: 'days_to_salary',
      values: { n: 24 },
      filter: null,
    });
  });

  it('early pool with a goal: rotates to the goal; each user has their own (IDOR)', async () => {
    const u = await newUser(h);
    const other = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u);
    await setUpTracker(other, SALARY);
    await phoneGoal(u);
    expect((await todayOf(u)).insight.key).toBe('days_to_salary');
    await nextDay(u, other);
    const second = (await todayOf(u)).insight;
    expect(second.key).not.toBe('days_to_salary');
    expect(['roll_left', 'goal_progress']).toContain(second.key);
    expect((await todayOf(other)).insight.key).toBe('days_to_salary');
  });

  it('from 10 spends: the main pool and the goal share, strongest first, then rotating', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u);
    await phoneGoal(u);
    await decemberSpends(u);
    await goTo('2026-12-10', u);
    const picks = [];
    for (let i = 0; i < 4; i++) {
      if (i > 0) await nextDay(u);
      picks.push((await todayOf(u)).insight);
    }
    expect(picks.map((p) => p.key)).toEqual([
      'days_of_work',
      'biggest_day',
      'goal_share',
      'days_of_work', // all resting: the strongest that wasn't yesterday's
    ]);
    // Shopping ₹3,000 is 20% of the ₹15,000 phone.
    expect(picks[2]).toEqual({
      key: 'goal_share',
      values: { category: 'shopping', pct: 20, goal: 'New phone' },
      filter: { category: 'shopping' },
    });
  });
});
