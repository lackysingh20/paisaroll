import { describe, expect, it } from 'vitest';
import {
  MONEY_TYPES,
  moneyType,
  type BucketHealthResult,
  type CycleExpense,
  type MoneyTypeInput,
} from '../src/analytics';
import type { CategoryId } from '../src/categories';
import { addDays, localDate as d } from '../src/dates';
import { rupees as R } from '../src/money';

// November 2026: the 1st is a Sunday; 9 weekend days, 21 weekdays.
const START = d('2026-11-01');
const END = d('2026-11-30');
const ROTA: CategoryId[] = [
  'food',
  'travel',
  'shopping',
  'health',
  'fun',
  'family',
  'other',
  'bills',
];
const on = (i: number) => addDays(START, i);
const x = (i: number, rs: number, category: CategoryId, more: Partial<CycleExpense> = {}) => ({
  amount: R(rs),
  on: on(i),
  category,
  ...more,
});
/** ₹300 a day across eight categories: nothing qualifies, so the type is Balanced. */
const BASE: CycleExpense[] = Array.from({ length: 30 }, (_, i) => x(i, 300, ROTA[i % 8]!));
const WEEKEND = [0, 6, 7, 13, 14, 20, 21, 27, 28];

const input = (over: Partial<MoneyTypeInput> = {}): MoneyTypeInput => ({
  cycle: { start: START, end: END },
  asOf: END,
  trackingSince: d('2026-10-01'),
  expenses: BASE,
  saving: { planned: null, deposited: R(0), depositDates: [] },
  health: null,
  previous: [],
  previousTypes: [],
  ...over,
});
const typeOf = (over: Partial<MoneyTypeInput> = {}) => {
  const r = moneyType(input(over)).result;
  return r.status === 'ready' ? r.type : r.status;
};
const ready = (over: Partial<MoneyTypeInput> = {}) => {
  const r = moneyType(input(over)).result;
  if (r.status !== 'ready') throw new Error('locked');
  return r;
};
const healthy: BucketHealthResult = {
  buckets: {
    home_bills: 'healthy',
    daily_needs: 'healthy',
    family: 'healthy',
    loans_emis: 'unavailable',
    lifestyle: 'healthy',
  },
  saved: 'healthy',
};

describe('money type: the 15 types (SH §12.7, re-based R5–R7, R11–R13)', () => {
  it('lists 15 types in four groups plus the fallback', () => {
    expect(MONEY_TYPES.length).toBe(15);
    expect(new Set(MONEY_TYPES.map((t) => t.group))).toEqual(
      new Set(['saving', 'when', 'what', 'how', 'fallback']),
    );
  });

  it('Balanced when nothing qualifies', () => {
    expect(ready()).toMatchObject({ type: 'balanced', also: null, soFar: false });
  });

  it('locked until 10 expenses and 15 days of data', () => {
    expect(typeOf({ expenses: BASE.slice(0, 9) })).toBe('locked');
    expect(typeOf({ trackingSince: d('2026-11-17') })).toBe('locked');
    expect(typeOf({ trackingSince: d('2026-11-16') })).toBe('balanced');
  });

  it('R5 Super Saver: goal deposits at least the planned saving', () => {
    const r = ready({ saving: { planned: R(10_000), deposited: R(12_000), depositDates: [] } });
    expect(r).toMatchObject({
      type: 'super_saver',
      proof: { deposited: R(12_000), planned: R(10_000) },
    });
    expect(typeOf({ saving: { planned: R(10_000), deposited: R(9_999), depositDates: [] } })).toBe(
      'balanced',
    );
    expect(typeOf({ saving: { planned: R(0), deposited: R(500), depositDates: [] } })).toBe(
      'balanced',
    );
  });

  it('On-Track Saver: a goal deposit in every full week of the cycle', () => {
    const dates = [on(2), on(9), on(16), on(23)];
    const saving = { planned: null, deposited: R(4_000), depositDates: dates };
    expect(ready({ saving })).toMatchObject({
      type: 'on_track_saver',
      proof: { weeks: 4, onTime: 4 },
    });
    expect(typeOf({ saving: { ...saving, depositDates: [on(2), on(9), on(23)] } })).toBe(
      'balanced',
    );
  });

  it('Comeback Kid: spend at least 15% below the usual', () => {
    const previous = ['2026-08-01', '2026-09-01', '2026-10-01'].map((s) => ({
      start: d(s),
      expenses: [{ amount: R(12_000), on: d(s), category: 'food' as const }],
    }));
    expect(ready({ previous })).toMatchObject({
      type: 'comeback_kid',
      proof: { changeBps: -2_500 },
    });
  });

  it('Weekend Spender: weekend daily average at least 1.5× the weekday average', () => {
    const extra = WEEKEND.map((i, k) => x(i, 300, ROTA[k % 7]!));
    const r = ready({ expenses: [...BASE, ...extra] });
    expect(r.type).toBe('weekend_spender');
    expect(r.proof.ratioTenths).toBe(21);
  });

  it('R6 Payday Splurger: at least 40% of Lifestyle spend in the first 5 days', () => {
    const r = ready({ expenses: [...BASE, x(1, 3_000, 'fun')] });
    expect(r).toMatchObject({
      type: 'payday_splurger',
      proof: { shareBps: 5_714 },
      also: 'big_ticket',
    });
  });

  it('Payday Splurger and Early Spender need data from the first day of the cycle', () => {
    expect(typeOf({ expenses: [...BASE, x(1, 3_000, 'fun')], trackingSince: on(1) })).toBe(
      'big_ticket',
    );
  });

  it('Night Owl: at least 30% of expenses after 10 pm (expenses with a known time only)', () => {
    const exps = BASE.map((e, i) => ({ ...e, hour: i % 3 === 0 ? 23 : 12 }));
    expect(ready({ expenses: exps })).toMatchObject({
      type: 'night_owl',
      proof: { shareBps: 3_333 },
    });
    expect(typeOf({ expenses: BASE.map((e, i) => (i % 3 === 0 ? { ...e, hour: 22 } : e)) })).toBe(
      'night_owl',
    );
  });

  it('Early Spender: last 7 days at most 40% of the first 7 (R13: rent and EMIs left out)', () => {
    const early = [0, 1, 2, 3, 4, 5, 6].map((i) => x(i, 500, 'food'));
    expect(ready({ expenses: [...BASE, ...early] })).toMatchObject({
      type: 'early_spender',
      proof: { first: R(5_600), last: R(1_800) },
    });
    expect(typeOf({ expenses: [...BASE, x(0, 15_000, 'rent'), x(1, 8_000, 'emis')] })).toBe(
      'balanced',
    );
  });

  it('R11 Foodie: Food at least 40% of spend (PROPOSED)', () => {
    const food = [10, 11, 12, 13, 14].map((i) => x(i, 1_000, 'food'));
    expect(ready({ expenses: [...BASE, ...food] })).toMatchObject({
      type: 'foodie',
      proof: { amount: R(6_200), shareBps: 4_429 },
    });
  });

  it('Shopaholic: Shopping at least 25%; Traveller: Travel at least 20%', () => {
    const shop = [10, 11, 12, 13, 14].map((i) => x(i, 1_000, 'shopping'));
    expect(typeOf({ expenses: [...BASE, ...shop] })).toBe('shopaholic');
    const travel = [10, 11, 12].map((i) => x(i, 1_000, 'travel'));
    expect(ready({ expenses: [...BASE, ...travel] })).toMatchObject({
      type: 'traveller',
      proof: { amount: R(4_200), shareBps: 3_500 },
    });
  });

  it('Auto-Pay Fan: 4 or more subscriptions, or subscriptions at least 8% of spend', () => {
    const four = BASE.map((e, i) => (i < 4 ? { ...e, subscription: true } : e));
    expect(ready({ expenses: four })).toMatchObject({
      type: 'auto_pay_fan',
      proof: { count: 4, amount: R(1_200) },
    });
    const two = [
      x(3, 400, 'bills', { subscription: true }),
      x(4, 400, 'fun', { subscription: true }),
    ];
    expect(typeOf({ expenses: [...BASE, ...two] })).toBe('auto_pay_fan');
    // 2 subscriptions, ₹600 of ₹9,000 (6.7%): neither rule.
    expect(
      typeOf({ expenses: BASE.map((e, i) => (i < 2 ? { ...e, subscription: true } : e)) }),
    ).toBe('balanced');
  });

  it('Little-by-Little: 40 or more expenses under ₹200', () => {
    const small = Array.from({ length: 40 }, (_, k) => x(k % 30, 150, 'other'));
    expect(ready({ expenses: [...BASE, ...small] })).toMatchObject({
      type: 'little_by_little',
      proof: { count: 40, amount: R(6_000) },
    });
    const at200 = Array.from({ length: 40 }, (_, k) => x(k % 30, 200, 'other'));
    expect(typeOf({ expenses: [...BASE, ...at200] })).not.toBe('little_by_little');
  });

  it('R12 Big-Ticket: one expense at least 25% of spend, leaving out Home & Bills and EMIs', () => {
    expect(ready({ expenses: [...BASE, x(15, 4_000, 'other')] })).toMatchObject({
      type: 'big_ticket',
      proof: { amount: R(4_000), shareBps: 3_306 },
    });
    expect(typeOf({ expenses: [...BASE, x(15, 15_000, 'rent')] })).toBe('balanced');
  });

  it('R7 Steady Planner: every bucket with a plan is Healthy, and so is saving', () => {
    expect(typeOf({ health: healthy })).toBe('steady_planner');
    expect(typeOf({ health: { ...healthy, saved: 'none_planned' } })).toBe('steady_planner');
    expect(typeOf({ health: { ...healthy, saved: 'okay' } })).toBe('balanced');
    expect(
      typeOf({ health: { ...healthy, buckets: { ...healthy.buckets, family: 'okay' } } }),
    ).toBe('balanced');
    const none: BucketHealthResult = {
      buckets: {
        home_bills: 'unavailable',
        daily_needs: 'unavailable',
        family: 'unavailable',
        loans_emis: 'unavailable',
        lifestyle: 'unavailable',
      },
      saved: 'unavailable',
    };
    expect(typeOf({ health: none })).toBe('balanced');
  });

  it('mid-cycle the type is "so far"', () => {
    expect(ready({ asOf: on(20) }).soFar).toBe(true);
  });
});

describe('money type: selection steps (SH §12.7)', () => {
  const shop3 = [10, 11, 12].map((i) => x(i, 1_000, 'shopping')); // Shopping 35% → strength 1.4
  const saver = (rs: number) => ({ planned: R(10_000), deposited: R(rs), depositDates: [] });

  it('step 3: a Saving type within 10% of the top wins (good news first)', () => {
    expect(ready({ expenses: [...BASE, ...shop3], saving: saver(13_000) })).toMatchObject({
      type: 'super_saver',
      also: 'shopaholic',
    });
    expect(ready({ expenses: [...BASE, ...shop3], saving: saver(12_000) })).toMatchObject({
      type: 'shopaholic',
      also: 'super_saver',
    });
  });

  it('step 3: exactly 90% of the top strength still counts as within 10%', () => {
    // Shopping ₹4,000 of ₹12,800 (31.25%) → 1.25; deposits ₹11,250 of ₹10,000 → 1.125 = 90% of 1.25.
    const shop = [10, 11, 12, 13].map((i) => x(i, 700, 'shopping'));
    const r = ready({ expenses: [...BASE, ...shop, x(15, 1_000, 'other')], saving: saver(11_250) });
    expect(r).toMatchObject({ type: 'super_saver', also: 'shopaholic' });
  });

  it('step 4: after two cycles of the same type, the 2nd-best takes over if within 80%', () => {
    const previousTypes = ['shopaholic', 'shopaholic'] as const;
    expect(
      ready({
        expenses: [...BASE, ...shop3],
        saving: saver(12_000),
        previousTypes: [...previousTypes],
      }),
    ).toMatchObject({ type: 'super_saver', inARow: 1 });
    expect(
      ready({
        expenses: [...BASE, ...shop3],
        saving: saver(10_000),
        previousTypes: [...previousTypes],
      }),
    ).toMatchObject({ type: 'shopaholic', inARow: 3 });
    expect(
      ready({
        expenses: [...BASE, ...shop3],
        saving: saver(12_000),
        previousTypes: ['traveller', 'shopaholic'],
      }),
    ).toMatchObject({ type: 'shopaholic', inARow: 2 });
  });

  it('step 5: equal strengths go Saving > How > When > What', () => {
    const four = BASE.map((e, i) => (i < 4 ? { ...e, subscription: true } : e)); // Auto-Pay 1.0
    expect(ready({ expenses: four, health: healthy })).toMatchObject({
      type: 'steady_planner',
      also: 'auto_pay_fan',
    });
  });

  it('step 5: equal strength in the same group falls back to the table order', () => {
    // Super Saver at exactly 100% and On-Track Saver both have strength 1.0.
    const saving = {
      planned: R(4_000),
      deposited: R(4_000),
      depositDates: [on(2), on(9), on(16), on(23)],
    };
    expect(ready({ saving })).toMatchObject({ type: 'super_saver', also: null });
  });

  it('step 7: the "also" type comes from a different group', () => {
    const shop = [10, 11, 12, 13, 14].map((i) => x(i, 1_000, 'shopping'));
    const travel = [15, 16].map((i) => x(i, 1_000, 'travel'));
    // Shopaholic and Traveller are both "What"; nothing from another group qualifies.
    expect(ready({ expenses: [...BASE, ...shop, ...travel] })).toMatchObject({
      type: 'shopaholic',
      also: null,
    });
  });

  it('strengths stay internal: the result carries no strength or score', () => {
    const r = moneyType(input({ expenses: [...BASE, ...shop3] }));
    expect(JSON.stringify(r.result)).not.toMatch(/strength|score/i);
    expect(r.internal.strengths.shopaholic).toBeCloseTo(1.4);
  });
});
