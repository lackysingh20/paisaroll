import { InsightKey } from '@paisaroll/contracts';
import { addDays, cycleOf, localDate as d, type LocalDate, type Paise } from '@paisaroll/engine';
import { describe, expect, it } from 'vitest';
import type { CycleFacts } from '../../src/modules/insights/facts';
import {
  body,
  homePool,
  mainPool,
  pickTiles,
  pickToday,
  type Candidate,
  type PoolExtras,
} from '../../src/modules/insights/pool';

/** PRD §8.11 and engine-spec §13.2–13.3: each insight, and exactly when it may appear. */
type Spend = [day: number, rupees: number, category?: string];
const NONE: PoolExtras = { salary: null, noSpendLastCycle: null, goal: null };
const PHONE = { name: 'New phone', targetPaise: 1_500_000 };

const spends = (start: LocalDate, xs: readonly Spend[]) =>
  xs.map(([day, rupees, category = 'food']) => ({
    amount: (rupees * 100) as Paise,
    on: addDays(start, day - 1),
    category: category as never,
  }));

/** The facts of the cycle holding `asOf` (salary day 1), with earlier full cycles oldest first. */
function facts(
  asOf: string,
  now: readonly Spend[],
  past: readonly (readonly Spend[])[] = [],
  noSpend: readonly string[] = [],
): CycleFacts {
  const span = cycleOf(d(asOf), 1);
  const previous: CycleFacts['previous'] = [];
  for (let i = past.length - 1, start = span.start; i >= 0; i -= 1) {
    start = cycleOf(addDays(start, -1), 1).start;
    previous.unshift({ start, expenses: spends(start, past[i]!) });
  }
  const expenses = spends(span.start, now);
  const byDay = new Map<LocalDate, number>();
  for (const e of expenses) byDay.set(e.on, (byDay.get(e.on) ?? 0) + e.amount);
  const top = [...byDay].sort((a, b) => b[1] - a[1])[0];
  return {
    span,
    asOf: d(asOf),
    remaps: {},
    expenses,
    previous,
    noSpendDays: noSpend.map(d),
    biggestDay: top ? { date: top[0], spentPaise: top[1] } : null,
  } as unknown as CycleFacts;
}
const find = (pool: readonly Candidate[], key: string) => {
  const c = pool.find((x) => x.key === key);
  return c ? body(c).values : null;
};
const same = (xs: Spend[]) => [xs, xs, xs];

describe('each insight appears only under its condition', () => {
  it.each([
    [
      '₹5,000 of food on ₹50,000 is 3 days of work',
      5_000,
      50_000,
      { category: 'food', tenths: 30 },
    ],
    ['half-up to one decimal', 250, 50_000, { category: 'food', tenths: 2 }],
    ['under half a tenth of a day says nothing', 80, 50_000, null],
    ['no salary known: nothing to compare with', 5_000, null, null],
  ])('days of work: %s', (_, rupees, salary, values) => {
    const x = { ...NONE, salary: salary === null ? null : ((salary * 100) as Paise) };
    expect(find(mainPool(facts('2027-01-10', [[2, rupees]]), x), 'days_of_work')).toEqual(values);
  });

  it.each([
    ['the top Lifestyle category over the goal', [[2, 3_000, 'shopping']], PHONE, 20],
    ['essentials never count, however big', [[2, 9_000, 'rent']], PHONE, null],
    ['no goal, no share', [[2, 3_000, 'shopping']], null, null],
    ['under half a percent says nothing', [[2, 74, 'shopping']], PHONE, null],
  ] as [string, Spend[], typeof PHONE | null, number | null][])(
    'goal share: %s',
    (_, now, goal, pct) => {
      const f = facts('2027-01-10', now);
      expect(find(homePool(f, { ...NONE, goal }), 'goal_share')).toEqual(
        pct === null ? null : { category: 'shopping', pct, goal: 'New phone' },
      );
      // Home only: a tile never shows it.
      expect(find(mainPool(f, { ...NONE, goal }), 'goal_share')).toBeNull();
    },
  );

  it.each([
    ['20% more than usual', [[2, 1_200]], same([[2, 1_000]]), 2_000],
    ['20% less than usual', [[2, 800]], same([[2, 1_000]]), -2_000],
    ['exactly the usual says nothing', [[2, 1_000]], same([[2, 1_000]]), null],
    ['only 2 full cycles: no "usual" yet', [[2, 1_200]], [[[2, 1_000]], [[2, 1_000]]], null],
    ['a usual of ₹0', [[2, 1_200]], [[], [], []], null],
    [
      'half-way through, later days wait',
      [[2, 1_200]],
      same([
        [2, 1_000],
        [20, 9_000],
      ]),
      2_000,
    ],
  ] as [string, Spend[], Spend[][], number | null][])('vs usual: %s', (_, now, past, bps) => {
    expect(find(mainPool(facts('2027-01-10', now, past), NONE), 'vs_usual')).toEqual(
      bps === null ? null : { changeBps: bps },
    );
  });

  it.each([
    ['exactly 15% over', [[2, 1_150]], 1_500],
    ['14.99% over', [[2, 1_149.9]], null],
    ['a drop is not a jump', [[2, 500]], null],
    ['a category with no usual', [[2, 500, 'gifts']], null],
  ] as [string, Spend[], number | null][])('category jump: %s', (_, now, bps) => {
    const f = facts('2027-01-10', now, same([[2, 1_000]]));
    expect(find(mainPool(f, NONE), 'category_jump')).toEqual(
      bps === null ? null : { category: 'food', changeBps: bps },
    );
  });

  it('category jump: the biggest one, and none before 3 full cycles', () => {
    const past: Spend[] = [
      [2, 1_000],
      [3, 1_000, 'fun'],
    ];
    const now: Spend[] = [
      [2, 1_300],
      [3, 1_600, 'fun'],
    ];
    expect(find(mainPool(facts('2027-01-10', now, same(past)), NONE), 'category_jump')).toEqual({
      category: 'fun',
      changeBps: 6_000,
    });
    expect(
      find(mainPool(facts('2027-01-10', now, [past, past]), NONE), 'category_jump'),
    ).toBeNull();
  });

  it('biggest day needs a second day to be bigger than', () => {
    const one = facts('2027-01-10', [
      [2, 100],
      [2, 100],
    ]);
    expect(find(mainPool(one, NONE), 'biggest_day')).toBeNull();
    const two = facts('2027-01-10', [
      [2, 100],
      [3, 900],
    ]);
    expect(find(mainPool(two, NONE), 'biggest_day')).toEqual({
      date: '2027-01-03',
      spentPaise: 90_000,
    });
  });

  it('no-spend days: only days marked, never a day with nothing logged', () => {
    const now: Spend[] = [[2, 100]];
    expect(find(mainPool(facts('2027-01-10', now), NONE), 'no_spend_days')).toBeNull();
    const marked = facts('2027-01-10', now, [], ['2027-01-03', '2027-01-04']);
    expect(find(mainPool(marked, NONE), 'no_spend_days')).toEqual({ n: 2 });
  });
});

// The report card and "usual" on the same screen compare a finished cycle with whole cycles
// (engine `samePoint`), so the tiles must too: PRD §8.11 "this cycle − 3-cycle average".
describe('a finished short month is compared with whole months', () => {
  const past: Spend[] = [
    [2, 1_000],
    [30, 1_000], // after February's last day
  ];
  it.each([
    ['2027-02-27', 10_000], // still open: like for like, ₹2,000 against ₹1,000
    ['2027-02-28', null], // finished: ₹2,000 against ₹2,000, exactly the usual
  ])('as of %s', (asOf, bps) => {
    const pool = mainPool(facts(asOf, [[2, 2_000]], same(past)), NONE);
    expect(find(pool, 'vs_usual')).toEqual(bps === null ? null : { changeBps: bps });
    expect(find(pool, 'category_jump')).toEqual(
      bps === null ? null : { category: 'food', changeBps: bps },
    );
  });
});

describe('what may be said, and in what order', () => {
  /** Every insight that can fire, fired at once. */
  const all = homePool(
    facts(
      '2027-01-10',
      [
        [2, 3_000],
        [3, 2_000, 'shopping'],
      ],
      same([[2, 1_000]]),
      ['2027-01-04'],
    ),
    { salary: 5_000_000 as Paise, noSpendLastCycle: null, goal: PHONE },
  );

  it('the pool holds only the documented insights', () => {
    expect(InsightKey.options.toSorted()).toEqual(
      [
        // PRD §8.11 rule 1
        ...['days_of_work', 'goal_share', 'vs_usual', 'merchant_group', 'biggest_day'],
        ...['category_jump', 'no_spend_days', 'subscriptions', 'goal_tip'],
        // rule 2
        ...['days_to_salary', 'streak_progress', 'roll_left', 'next_bill', 'goal_progress'],
        'emergency_progress',
      ].toSorted(),
    );
    // Merchant group and subscriptions need merchant names, which entries don't hold.
    expect(all.map((c) => c.key).toSorted()).toEqual([
      'biggest_day',
      'category_jump',
      'days_of_work',
      'goal_share',
      'no_spend_days',
      'vs_usual',
    ]);
  });

  it('carries only the member’s own numbers: no strength, no rank, no one else', () => {
    for (const c of all)
      expect(Object.keys(body(c)).toSorted()).toEqual(['filter', 'key', 'values']);
    const fields = new Set(all.flatMap((c) => Object.keys(c.values)));
    expect([...fields].toSorted()).toEqual([
      'category',
      'changeBps',
      'date',
      'goal',
      'n',
      'pct',
      'spentPaise',
      'tenths',
    ]);
  });

  it('saving news comes first, on Home and on the tiles', () => {
    expect(pickToday(all, [], d('2027-01-10'))?.key).toBe('no_spend_days');
    expect(pickTiles(all, new Set())[0]?.key).toBe('no_spend_days');
    // Spending less than usual is saving news too, ahead of a stronger biggest day.
    const less = mainPool(
      facts(
        '2027-01-10',
        [
          [2, 10],
          [3, 800],
        ],
        same([[2, 1_000]]),
      ),
      NONE,
    );
    expect(pickTiles(less, new Set()).map((c) => c.key)).toEqual(['vs_usual', 'biggest_day']);
  });

  it('Home: never yesterday’s, rested for 7 days, and then free again', () => {
    const today = d('2027-01-10');
    const shownOn = (days: number) => [{ key: 'no_spend_days', on: addDays(today, -days) }];
    for (const days of [1, 2, 7])
      expect(pickToday(all, shownOn(days), today)?.key, `${days} days ago`).not.toBe(
        'no_spend_days',
      );
    expect(pickToday(all, shownOn(8), today)?.key).toBe('no_spend_days');
  });

  it('tiles: two at most, never one from the cycle before, never the goal share', () => {
    expect(pickTiles(all, new Set())).toHaveLength(2);
    const rest = pickTiles(all, new Set(['no_spend_days', 'vs_usual', 'category_jump']));
    expect(rest.map((c) => c.key).toSorted()).toEqual(['biggest_day', 'days_of_work']);
    expect(pickTiles(all, new Set(all.map((c) => c.key)))).toEqual([]);
  });
});
