import { describe, expect, it } from 'vitest';
import { goalTip } from '../src/analytics';
import type { CategoryId } from '../src/categories';
import { addDays, localDate as d } from '../src/dates';
import { paise, rupees as R } from '../src/money';

const TODAY = d('2026-11-30');
const x = (rs: number, category: CategoryId) => ({ amount: R(rs), category });
const FUN12 = Array.from({ length: 12 }, () => x(250, 'fun')); // ₹3,000 on Fun
const goal = { target: R(60_000), saved: R(10_000) };

describe('R8 PROPOSED: goal tip (SH §12.6)', () => {
  it('cuts 2 typical top-Lifestyle spends a week, adds them to monthly saving, recomputes the date', () => {
    // typical ₹250 × 2 × 52 ÷ 12 = ₹2,166 a month (to the rupee, rounded down)
    // ₹50,000 left: ₹5,000 a month → 300 days; ₹7,166 a month → 210 days
    expect(
      goalTip({
        expenses: [...FUN12, x(900, 'shopping'), x(2_000, 'food')],
        goal,
        monthlySaving: R(5_000),
        today: TODAY,
      }),
    ).toEqual({
      category: 'fun',
      typical: R(250),
      perMonth: R(2_166),
      oldDate: addDays(TODAY, 300),
      newDate: addDays(TODAY, 210),
    });
  });

  it('typical is the median spend; the cut never exceeds what the category cost this cycle', () => {
    const fun = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1_000].map((n) => x(n, 'fun'));
    const tip = goalTip({ expenses: fun, goal, monthlySaving: R(5_000), today: TODAY })!;
    expect(tip.typical).toBe(R(550));
    expect(tip.perMonth).toBe(R(4_766));
    const few = [...Array.from({ length: 9 }, () => x(100, 'food')), x(5_000, 'fun')];
    expect(goalTip({ expenses: few, goal, monthlySaving: R(5_000), today: TODAY })!.perMonth).toBe(
      R(5_000),
    );
  });

  it('only shown if it brings the goal at least 2 weeks closer', () => {
    // ₹10,000 left: ₹5,700 a month → 53 days; ₹7,866 → 39 days: exactly 14 days sooner.
    const near = { target: R(20_000), saved: R(10_000) };
    expect(
      goalTip({ expenses: FUN12, goal: near, monthlySaving: R(5_700), today: TODAY }),
    ).toMatchObject({
      oldDate: addDays(TODAY, 53),
      newDate: addDays(TODAY, 39),
    });
    expect(goalTip({ expenses: FUN12, goal, monthlySaving: R(1_00_000), today: TODAY })).toBeNull();
  });

  it('with nothing saved monthly yet, the tip still gives a date', () => {
    expect(goalTip({ expenses: FUN12, goal, monthlySaving: R(0), today: TODAY })).toMatchObject({
      oldDate: null,
      newDate: addDays(TODAY, 693),
    });
  });

  it('nothing to show: under 10 expenses, no Lifestyle spend, or the goal already met', () => {
    expect(
      goalTip({ expenses: FUN12.slice(0, 9), goal, monthlySaving: R(5_000), today: TODAY }),
    ).toBeNull();
    const noLife = Array.from({ length: 12 }, () => x(250, 'food'));
    expect(goalTip({ expenses: noLife, goal, monthlySaving: R(5_000), today: TODAY })).toBeNull();
    expect(
      goalTip({
        expenses: FUN12,
        goal: { target: R(1_000), saved: R(1_000) },
        monthlySaving: R(5_000),
        today: TODAY,
      }),
    ).toBeNull();
  });

  it('nothing to show when the cut rounds down to ₹0 a month', () => {
    const tiny = Array.from({ length: 12 }, () => ({
      amount: paise(10),
      category: 'fun' as const,
    }));
    expect(goalTip({ expenses: tiny, goal, monthlySaving: R(0), today: TODAY })).toBeNull();
  });

  it('honours bucket remaps: a category moved out of Lifestyle is not the tip', () => {
    const r = goalTip({
      expenses: [...FUN12, x(900, 'shopping')],
      remaps: { fun: 'daily_needs' },
      goal,
      monthlySaving: R(5_000),
      today: TODAY,
    });
    expect(r?.category).toBe('shopping');
  });
});
