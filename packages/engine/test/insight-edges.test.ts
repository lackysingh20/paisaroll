import { describe, expect, it } from 'vitest';
import {
  dailyPlanOf,
  goalTip,
  moneyType,
  reportCard,
  type BucketHealthResult,
  type CycleExpense,
  type MoneyTypeInput,
  type MoneyTypeKey,
} from '../src/analytics';
import type { CategoryId } from '../src/categories';
import { addDays, localDate as d, type LocalDate } from '../src/dates';
import { paise, rupees as R } from '../src/money';

// The edges of engine-spec §13 that no other test held: each was found by changing one operator or
// number in src/analytics and seeing every test still pass.

const NOV = { start: d('2026-11-01'), end: d('2026-11-30') };
const on = (day: number) => addDays(NOV.start, day - 1);
const spend = (when: LocalDate, amount: number, category: CategoryId): CycleExpense => ({
  amount: R(amount),
  on: when,
  category,
});

describe('§13.6 the report card reads the cycle so far, and nothing else', () => {
  const previous = ['2026-08-01', '2026-09-01', '2026-10-01'].map((s) => ({
    start: d(s),
    expenses: [spend(d(s), 1_000, 'food')],
  }));
  const card = (asOf: LocalDate, expenses: CycleExpense[], past = previous) => {
    const r = reportCard({ cycle: NOV, asOf, expenses, previous: past });
    if (r.status !== 'ready') throw new Error(r.status);
    return r;
  };

  it('counts a spend dated today, and one on the first day', () => {
    const r = card(on(10), [spend(on(1), 600, 'food'), spend(on(10), 700, 'food')]);
    expect(r.categories).toEqual([{ category: 'food', grade: 'C', spent: R(1_300) }]);
  });

  it('leaves out a spend from the cycle before and one dated after today', () => {
    const outside = [spend(addDays(NOV.start, -1), 900, 'food'), spend(on(11), 900, 'food')];
    expect(card(on(10), [spend(on(5), 1_000, 'food'), ...outside]).categories).toEqual([
      { category: 'food', grade: 'A', spent: R(1_000) },
    ]);
  });

  it('the one to fix is the worst grade, even when a better grade cost more', () => {
    const past = previous.map((p) => ({
      ...p,
      expenses: [spend(p.start, 1_000, 'food'), spend(p.start, 10_000, 'shopping')],
    }));
    const spends = [spend(on(2), 1_600, 'food'), spend(on(2), 11_500, 'shopping')];
    const r = card(NOV.end, spends, past);
    const grade = (c: string) => r.categories.find((x) => x.category === c)!.grade;
    expect(grade('food') > grade('shopping') && grade('shopping') > 'A').toBe(true);
    expect(r.fixOne).toBe('food');
  });

  it('at the end of a 30-day cycle, the 31st of a longer past cycle still counts', () => {
    const october31 = [
      ...previous.slice(0, 2),
      { start: d('2026-10-01'), expenses: [spend(d('2026-10-31'), 1_000, 'food')] },
    ];
    // The usual is ₹1,000. Without 31 October it would be ₹667, and ₹1,000 a D.
    expect(card(NOV.end, [spend(on(2), 1_000, 'food')], october31).overall).toBe('A');
  });
});

describe('§13.4 and §13.3 rounding that never promises more than there is', () => {
  it('the daily plan is rounded down to the paisa', () => {
    const plan = {
      ...{ home_bills: R(0), family: R(0), loans_emis: R(0) },
      ...{ daily_needs: R(1_000), lifestyle: R(1_000) },
    };
    expect(dailyPlanOf(plan, NOV)).toBe(66_66); // 2,000 ÷ 30 = 66.666…
  });

  const goal = { target: R(60_000), saved: R(10_000) };
  const tip = (amounts: number[], over: Partial<Parameters<typeof goalTip>[0]> = {}) =>
    goalTip({
      expenses: amounts.map((a) => ({ amount: paise(a), category: 'fun' as const })),
      goal,
      monthlySaving: R(1_000),
      today: NOV.end,
      ...over,
    });
  it('the typical spend is the middle one whatever order the spends come in', () => {
    const shuffled = [900, 100, 800, 200, 700, 300, 600, 400, 500, 1_000, 550].map((r) => r * 100);
    expect(tip(shuffled)!.typical).toBe(R(550));
  });
  it('halfway between two middle spends goes down to the paisa', () => {
    expect(tip([...Array<number>(5).fill(200_00), ...Array<number>(5).fill(200_01)])!.typical).toBe(
      200_00,
    );
  });
  it('no tip once the goal is met, even with nothing saved a month', () => {
    const met = { goal: { target: R(10_000), saved: R(10_000) }, monthlySaving: R(0) };
    expect(tip(Array<number>(12).fill(250_00), met)).toBeNull();
  });
});

describe('§13.5 money type edges', () => {
  const ROTA = ['food', 'travel', 'shopping', 'health', 'fun', 'family', 'other', 'bills'] as const;
  /** ₹300 a day across eight categories: Balanced. */
  const EVEN = Array.from({ length: 30 }, (_, i) => spend(on(i + 1), 300, ROTA[i % 8]!));
  const run = (over: Partial<MoneyTypeInput>) => {
    const { result, internal } = moneyType({
      ...{ cycle: NOV, asOf: NOV.end, trackingSince: d('2026-10-01'), expenses: EVEN },
      saving: { planned: null, deposited: R(0), depositDates: [] },
      ...{ health: null, previous: [], previousTypes: [] },
      ...over,
    });
    if (result.status !== 'ready') throw new Error(result.status);
    return { ...result, strengths: internal.strengths };
  };
  const deposits = (days: number[]) => ({
    saving: { planned: null, deposited: R(100), depositDates: days.map(on) },
  });

  it('On-Track Saver: a deposit on the first or the last day of a week is in that week', () => {
    expect(run(deposits([1, 8, 15, 22])).type).toBe('on_track_saver');
    expect(run(deposits([7, 14, 21, 28])).type).toBe('on_track_saver');
    expect(run(deposits([8, 9, 15, 22])).type).toBe('balanced'); // day 8 is week 2, so week 1 has none
  });

  it('Early Spender: the last 7 days are days 24 to 30 of a 30-day cycle', () => {
    const early = (lastDay: number) =>
      run({
        expenses: [
          ...Array.from({ length: 10 }, (_, i) => spend(on((i % 7) + 1), 100, ROTA[i % 5]!)),
          spend(on(lastDay), 401, 'health'),
        ],
      }).strengths.early_spender;
    expect(early(23)).toBe(5); // nothing in the last 7 days: the strength stops at 5
    expect(early(24)).toBeUndefined(); // ₹401 is over 40% of ₹1,000
  });

  it('Big-Ticket: exactly 25% of variable spend qualifies, a paisa less does not', () => {
    const with_ = (big: number) =>
      run({
        expenses: [
          ...Array.from({ length: 30 }, (_, i) => spend(on(i + 1), 100, ROTA[i % 7]!)),
          { ...spend(on(15), 0, 'health'), amount: paise(big) },
        ],
      }).strengths.big_ticket;
    expect(with_(1_000_00)).toBe(1);
    expect(with_(999_99)).toBeUndefined();
  });

  it('a spend outside the cycle changes nothing', () => {
    const before = spend(addDays(NOV.start, -1), 50_000, 'shopping');
    expect(run({ expenses: [...EVEN, before] }).type).toBe('balanced');
  });

  const healthy: BucketHealthResult = {
    buckets: {
      ...{ home_bills: 'healthy', daily_needs: 'healthy', family: 'healthy' },
      ...{ loans_emis: 'unavailable', lifestyle: 'healthy' },
    },
    saved: 'healthy',
  };
  it('step 5: Steady Planner (How) at strength 1 ties with On-Track Saver (Saving), which wins', () => {
    const both = run({ ...deposits([1, 8, 15, 22]), health: healthy });
    expect([both.type, both.also]).toEqual(['on_track_saver', 'steady_planner']);
    expect(both.strengths).toMatchObject({ on_track_saver: 1, steady_planner: 1 });
  });

  it('step 5: at equal strength Steady Planner (How) beats Night Owl (When)', () => {
    const timed = EVEN.map((e, i) => ({ ...e, hour: i < 9 ? 22 : 9 })); // 9 of 30 after 10 pm: 30%
    expect(run({ expenses: timed }).type).toBe('night_owl');
    const both = run({ expenses: timed, health: healthy });
    expect(both.strengths).toMatchObject({ night_owl: 1, steady_planner: 1 });
    expect([both.type, both.also]).toEqual(['steady_planner', 'night_owl']);
  });

  it('step 4: a second-best at exactly 80% takes over; a little under does not', () => {
    const past: MoneyTypeKey[] = ['auto_pay_fan', 'auto_pay_fan'];
    // Auto-Pay Fan: 5 subscriptions ÷ 4 = 1.25. Steady Planner: 1.0, which is exactly 80%.
    const subs = (n: number) => EVEN.map((e, i) => ({ ...e, subscription: i < n }));
    const at80 = run({ expenses: subs(5), health: healthy, previousTypes: past });
    expect(at80.strengths).toMatchObject({ auto_pay_fan: 1.25, steady_planner: 1 });
    expect(at80.type).toBe('steady_planner');
    const under = run({ expenses: subs(6), health: healthy, previousTypes: past });
    expect([under.type, under.inARow]).toEqual(['auto_pay_fan', 3]);
  });
});
