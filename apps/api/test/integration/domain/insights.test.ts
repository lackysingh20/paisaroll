import {
  getDayMap,
  getInsightsSummary,
  getMoneyType,
  getReportCard,
  pushEntries,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import {
  ev,
  expense,
  insertEntry,
  newUser,
  push,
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

async function nextDay(u: User, days = 1) {
  h.clock.advance(days * DAY);
  await u.renew();
}

async function pushOk(u: User, events: unknown[]) {
  const res = await push(h, u, events);
  expectContract(res, pushEntries, 200);
  return res.body;
}

const spend = (u: User, entryDate: string, rupees: number, category = 'food') =>
  insertEntry(h, u.id, {
    amountPaise: rs(rupees),
    entryDate,
    category: category as (typeof schema.category.enumValues)[number],
  });

async function moneyTypeOf(u: User) {
  const res = await u.as('GET', '/insights/money-type');
  expectContract(res, getMoneyType, 200);
  return res.body;
}

async function reportCardOf(u: User, cycle?: string) {
  const res = await u.as('GET', `/insights/report-card${cycle ? `?cycle=${cycle}` : ''}`);
  expectContract(res, getReportCard, 200);
  return res.body;
}

async function dayMapOf(u: User, cycle?: string) {
  const res = await u.as('GET', `/insights/daymap${cycle ? `?cycle=${cycle}` : ''}`);
  expectContract(res, getDayMap, 200);
  return res.body;
}

/** What the cycle-close job will write: a closed cycle's summary (only the fields a test sets). */
async function closedSummary(
  userId: string,
  cycleStart: string,
  cycleEnd: string,
  extra: Partial<typeof schema.monthlySummaries.$inferInsert> = {},
) {
  await h.db.insert(schema.monthlySummaries).values({
    userId,
    cycleStart,
    cycleEnd,
    spentPaise: 0,
    incomePaise: 0,
    savedPaise: 0,
    actuals: {},
    categoryMap: {},
    daysLogged: 0,
    noSpendDays: 0,
    lateEntriesUntil: cycleEnd,
    ...extra,
  });
}

describe('insights before tracker setup', () => {
  it('answers 404 tracker_not_set_up for cycle reads; the money type is simply locked', async () => {
    const u = await newUser(h);
    for (const [path, route] of [
      ['/insights/report-card', getReportCard],
      ['/insights/daymap', getDayMap],
    ] as const) {
      const res = await u.as('GET', path);
      expectContract(res, route, 404);
      expect(res.body.error.code).toBe('tracker_not_set_up');
    }
    // The contract has no 404 here: with nothing tracked, all of it is still needed.
    expect(await moneyTypeOf(u)).toEqual({
      current: { status: 'locked', spendsNeeded: 10, daysNeeded: 15 },
      history: [],
    });
  });

  it('reads only cycles since tracking started: others are 404, a bad date is 400', async () => {
    const u = await newUser(h);
    await setUpTracker(u, SALARY); // 6 Dec, salary day 1
    for (const route of [getReportCard, getDayMap]) {
      const path = route === getReportCard ? '/insights/report-card' : '/insights/daymap';
      for (const cycle of ['2026-11-01', '2026-12-02']) {
        const res = await u.as('GET', `${path}?cycle=${cycle}`);
        expectContract(res, route, 404);
        expect(res.body.error.code).toBe('not_found');
      }
      expectContract(await u.as('GET', `${path}?cycle=soon`), route, 400);
    }
  });
});

describe('money type (SH §12.7; PRD §8.6)', () => {
  it('says what is still needed, then unlocks at 10 spends and 15 days (step 1)', async () => {
    const u = await newUser(h);
    const other = await newUser(h);
    await setUpTracker(u, SALARY); // tracking since 6 Dec (a Sunday)
    await setUpTracker(other, SALARY);
    for (let i = 0; i < 3; i++) await spend(u, '2026-12-06', 500, 'shopping');
    expect((await moneyTypeOf(u)).current).toEqual({
      status: 'locked',
      spendsNeeded: 7,
      daysNeeded: 14,
    });

    await goTo('2026-12-20', u, other); // day 15 of data
    expect((await moneyTypeOf(u)).current).toEqual({
      status: 'locked',
      spendsNeeded: 7,
      daysNeeded: 0,
    });

    for (const day of ['14', '15', '16', '17', '18', '18', '18']) {
      await spend(u, `2026-12-${day}`, 500, 'shopping');
    }
    expect(await moneyTypeOf(u)).toEqual({
      current: {
        status: 'ready',
        type: 'shopaholic',
        also: null,
        proof: { amount: rs(5_000), shareBps: 10_000 },
        inARow: 1,
        soFar: true,
      },
      history: [],
    });

    // Another user's spends never count (IDOR).
    expect((await moneyTypeOf(other)).current).toEqual({
      status: 'locked',
      spendsNeeded: 10,
      daysNeeded: 0,
    });
  });

  it('lists the last 6 closed types newest first, and they count for "in a row" (step 4)', async () => {
    const u = await newUser(h);
    await setUpTracker(u, SALARY); // 6 Dec, salary day 1
    await goTo('2027-08-20', u);
    const closed: [string, string, (typeof schema.moneyType.enumValues)[number] | null][] = [
      ['2026-12-01', '2026-12-31', 'balanced'],
      ['2027-01-01', '2027-01-31', 'foodie'],
      ['2027-02-01', '2027-02-28', 'traveller'],
      ['2027-03-01', '2027-03-31', null], // locked that cycle: no type
      ['2027-04-01', '2027-04-30', 'foodie'],
      ['2027-05-01', '2027-05-31', 'balanced'],
      ['2027-06-01', '2027-06-30', 'shopaholic'],
      ['2027-07-01', '2027-07-31', 'shopaholic'],
    ];
    for (const [start, end, moneyType] of closed)
      await closedSummary(u.id, start, end, { moneyType });
    // Weekdays after the first week, so only Shopaholic qualifies.
    for (const day of ['09', '10', '11', '12', '13']) {
      await spend(u, `2027-08-${day}`, 500, 'shopping');
      await spend(u, `2027-08-${day}`, 500, 'shopping');
    }

    expect(await moneyTypeOf(u)).toEqual({
      current: {
        status: 'ready',
        type: 'shopaholic',
        also: null,
        proof: { amount: rs(5_000), shareBps: 10_000 },
        inARow: 3,
        soFar: true,
      },
      history: [
        { cycleStart: '2027-07-01', type: 'shopaholic' },
        { cycleStart: '2027-06-01', type: 'shopaholic' },
        { cycleStart: '2027-05-01', type: 'balanced' },
        { cycleStart: '2027-04-01', type: 'foodie' },
        { cycleStart: '2027-02-01', type: 'traveller' },
        { cycleStart: '2027-01-01', type: 'foodie' },
      ],
    });
  });
});

describe('report card (SH §12.8; CL 32, CL 73; PRD §8.8)', () => {
  it('GR-1, setup on a salary day: building the baseline until the 4th salary day', async () => {
    const u = await newUser(h);
    await setUpTracker(u, { salaryDay: 6, ...SALARY }); // 6 Dec is salary day 0, never salary day 1
    await spend(u, '2026-12-06', 1_000);
    await spend(u, '2027-01-06', 1_000);
    await spend(u, '2027-02-06', 1_000);
    await spend(u, '2027-03-06', 1_300);

    await goTo('2027-03-06', u); // the 3rd salary day
    expect(await reportCardOf(u)).toEqual({ status: 'building_baseline', cyclesLeft: 1 });
    expect(await reportCardOf(u, '2027-02-06')).toEqual({
      status: 'building_baseline',
      cyclesLeft: 1,
    });

    await goTo('2027-04-06', u); // the 4th salary day
    await spend(u, '2027-04-06', 1_000);
    // The cycle that just closed, against the 3 full cycles before it (the setup cycle was full).
    expect(await reportCardOf(u, '2027-03-06')).toEqual({
      status: 'ready',
      soFar: false,
      overall: 'C',
      categories: [{ category: 'food', grade: 'C', spentPaise: rs(1_300) }],
      fixOne: 'food',
    });
    // This cycle so far, against the same day of the 3 cycles before it.
    expect(await reportCardOf(u)).toEqual({
      status: 'ready',
      soFar: true,
      overall: 'A',
      categories: [{ category: 'food', grade: 'A', spentPaise: rs(1_000) }],
      fixOne: null,
    });
  });

  // Lane R batch 3: CL 73 puts the first grade on the 4th salary day after setup, so the setup
  // cycle still has 4 salary days to go ("Your first report card comes after 4 more salary days").
  it('CL 73: in the setup cycle, 4 more salary days until the first grade', async () => {
    const u = await newUser(h);
    await setUpTracker(u, { salaryDay: 6, ...SALARY }); // 6 Dec is salary day 0
    await goTo('2026-12-20', u);
    expect(await reportCardOf(u)).toEqual({ status: 'building_baseline', cyclesLeft: 4 });
    await goTo('2027-01-06', u); // salary day 1: Feb, Mar and Apr to go
    expect(await reportCardOf(u)).toEqual({ status: 'building_baseline', cyclesLeft: 3 });
  });

  it('CL 73, joined mid-cycle: the short setup cycle also has 4 more salary days to go', async () => {
    const u = await newUser(h);
    await setUpTracker(u, SALARY); // 6 Dec, salary day 1: the first grade is on 1 Apr (GR-1a)
    expect(await reportCardOf(u)).toEqual({ status: 'building_baseline', cyclesLeft: 4 });
  });

  it('GR-1a, joined mid-cycle: the short first cycle is not one of the 3', async () => {
    const u = await newUser(h);
    await setUpTracker(u, SALARY); // 6 Dec, salary day 1: December is short
    for (const day of ['2026-12-06', '2027-01-01', '2027-02-01', '2027-03-01', '2027-04-01']) {
      await spend(u, day, 1_000);
    }

    await goTo('2027-04-01', u); // the 4th salary day
    expect(await reportCardOf(u, '2027-03-01')).toEqual({
      status: 'building_baseline',
      cyclesLeft: 1,
    });
    expect(await reportCardOf(u)).toMatchObject({ status: 'ready', soFar: true, overall: 'A' });

    await goTo('2027-05-01', u); // the 5th
    expect(await reportCardOf(u, '2027-04-01')).toMatchObject({
      status: 'ready',
      soFar: false,
      overall: 'A',
    });
  });

  it('shows a closed cycle as it closed (CL 63), and only the caller’s (IDOR)', async () => {
    const u = await newUser(h);
    const other = await newUser(h);
    await setUpTracker(u, SALARY);
    await setUpTracker(other, SALARY);
    await goTo('2027-01-03', u, other);
    const locked = {
      status: 'ready',
      soFar: false,
      overall: 'B',
      categories: [{ category: 'food', grade: 'B', spentPaise: rs(1_100) }],
      fixOne: 'food',
    };
    await closedSummary(u.id, '2026-12-01', '2026-12-31', { reportCard: locked });

    expect(await reportCardOf(u, '2026-12-01')).toEqual(locked);
    expect(await reportCardOf(other, '2026-12-01')).toEqual({
      status: 'building_baseline',
      cyclesLeft: 3,
    });
  });
});

describe('day map (SH §12.5; PRD §8.5; engine-spec §13.4)', () => {
  it('DM-1 with no plan: fixed bands, today and future, facts and weekday averages', async () => {
    const u = await newUser(h);
    await setUpTracker(u, SALARY); // skip path: no quiz, no plan; 6 Dec is a Sunday
    await spend(u, '2026-12-06', 299);
    await nextDay(u); // Mon 7 Dec
    await pushOk(u, [ev.noSpend(h)]);
    await nextDay(u); // Tue 8 Dec: a tap, then a spend that cancels it (CL 70)
    await pushOk(u, [ev.noSpend(h)]);
    await pushOk(u, [ev.create(h, expense(h, rs(300)))]);
    await spend(u, '2026-12-09', 500);
    await spend(u, '2026-12-09', 299, 'other');
    await spend(u, '2026-12-10', 800);
    await spend(u, '2026-12-12', 200);
    await goTo('2026-12-14', u); // Monday

    const map = await dayMapOf(u);
    expect(map.cycle).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(map.days).toHaveLength(31);
    const cells = Object.fromEntries(
      map.days.map((d: { date: string; band: string; spentPaise: number }) => [
        d.date.slice(8),
        [d.band, d.spentPaise],
      ]),
    );
    expect(cells).toMatchObject({
      '01': ['nothing_logged', 0],
      '05': ['nothing_logged', 0],
      '06': ['light', rs(299)],
      '07': ['no_spend', 0],
      '08': ['medium', rs(300)],
      '09': ['medium', rs(799)],
      '10': ['dark', rs(800)],
      '11': ['nothing_logged', 0],
      '12': ['light', rs(200)],
      '13': ['nothing_logged', 0],
      '14': ['nothing_logged', 0],
      '15': ['future', 0],
      '31': ['future', 0],
    });
    // Days with nothing logged are unknown, not ₹0 (product rule 2): Sunday is 6 Dec alone.
    expect(map.weekdayAverages).toEqual([
      { weekday: 0, averagePaise: rs(299) },
      { weekday: 1, averagePaise: 0 },
      { weekday: 2, averagePaise: rs(300) },
      { weekday: 3, averagePaise: rs(799) },
      { weekday: 4, averagePaise: rs(800) },
      { weekday: 5, averagePaise: 0 },
      { weekday: 6, averagePaise: rs(200) },
    ]);
    expect(map).toMatchObject({
      noSpendDays: 1,
      noSpendDaysLastCycle: null,
      biggestDay: { date: '2026-12-10', spentPaise: rs(800) },
    });
  });

  it('R10 with a plan: Daily needs + Lifestyle against the daily plan; past cycles; IDOR', async () => {
    const u = await newUser(h);
    const other = await newUser(h);
    await takeQuiz(u); // parity: Daily needs ₹6,000 + Lifestyle ₹5,000 → ₹354.83 a day in December
    await setUpTracker(u);
    await setUpTracker(other, SALARY);
    await spend(u, '2026-12-06', 354);
    await spend(u, '2026-12-07', 355, 'eating_out');
    await spend(u, '2026-12-08', 15_000, 'rent');
    await spend(u, '2026-12-09', 887);
    await spend(u, '2026-12-10', 888);
    await goTo('2026-12-11', u, other);
    await pushOk(u, [ev.noSpend(h)]);

    const bands = (map: { days: { date: string; band: string }[] }, from: number, to: number) =>
      map.days.slice(from - 1, to).map((d) => d.band);
    const december = ['light', 'medium', 'light', 'medium', 'dark', 'no_spend'];
    expect(bands(await dayMapOf(u), 6, 12)).toEqual([...december, 'future']);

    await goTo('2027-01-05', u, other);
    await pushOk(u, [ev.noSpend(h)]);
    const past = await dayMapOf(u, '2026-12-01');
    expect(bands(past, 6, 12)).toEqual([...december, 'nothing_logged']);
    expect(past.days.some((d: { band: string }) => d.band === 'future')).toBe(false);
    expect(past).toMatchObject({
      noSpendDays: 1,
      noSpendDaysLastCycle: null,
      biggestDay: { date: '2026-12-08', spentPaise: rs(15_000) },
    });
    expect(await dayMapOf(u)).toMatchObject({
      cycle: { start: '2027-01-01', end: '2027-01-31' },
      noSpendDays: 1,
      noSpendDaysLastCycle: 1,
      biggestDay: null,
    });

    const theirs = await dayMapOf(other, '2026-12-01');
    expect(theirs).toMatchObject({ noSpendDays: 0, biggestDay: null });
    expect(theirs.days.every((d: { spentPaise: number }) => d.spentPaise === 0)).toBe(true);
  });
});

// Lane R batch 3: engine-spec §13.5 ("Late entries accepted under CL 63 never change a locked
// type") and PRD §8.12 AC 3 (a closed cycle's money type in Insights equals its monthly read).
describe('a closed cycle keeps the money type it locked with', () => {
  it('GET /insights/summary for a closed cycle returns the stored type, not a recomputed one', async () => {
    const u = await newUser(h);
    await setUpTracker(u, SALARY); // 6 Dec, salary day 1
    await goTo('2027-02-03', u);
    await closedSummary(u.id, '2027-01-01', '2027-01-31', {
      moneyType: 'shopaholic',
      moneyTypeAlso: null,
      moneyTypeProof: { amount: rs(5_000), shareBps: 3_000 },
    });
    // January's live facts now hold nothing that makes a Shopaholic.
    await spend(u, '2027-01-28', 400, 'food');

    const res = await u.as('GET', '/insights/summary?cycle=2027-01-01');
    expectContract(res, getInsightsSummary, 200);
    expect(res.body.moneyType).toMatchObject({
      status: 'ready',
      type: 'shopaholic',
      proof: { amount: rs(5_000), shareBps: 3_000 },
      soFar: false,
    });
  });
});
