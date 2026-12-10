import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  bucketHealth,
  bucketPlan,
  dailyPlanOf,
  DAY_MAP_CONFIG,
  dayBand,
  lifestyleWithinPlan,
  setAsideRemaining,
  type BucketPlan,
} from '../src/analytics';
import { assess } from '../src/assessment';
import { localDate as d } from '../src/dates';
import { paise, rupees, type Paise } from '../src/money';
import { answers } from './helpers';

const R = rupees;
const plan10k: BucketPlan = {
  home_bills: R(10_000),
  daily_needs: R(10_000),
  family: R(10_000),
  loans_emis: R(10_000),
  lifestyle: R(5_000),
};
const spent = (b: Partial<Record<keyof BucketPlan, number>>) => ({
  home_bills: R(b.home_bills ?? 0),
  daily_needs: R(b.daily_needs ?? 0),
  family: R(b.family ?? 0),
  loans_emis: R(b.loans_emis ?? 0),
  lifestyle: R(b.lifestyle ?? 0),
});
const noSaving = { planned: R(0), deposited: R(0) };

describe('R1 PROPOSED: each bucket’s plan comes from the quiz', () => {
  it('master plan §11: home + premium, the other essentials as answered, Lifestyle from the plan', () => {
    const a = answers({ home: 12_000, premium: 1_000, daily: 6_000, family: 2_500, emi: 2_000 });
    expect(bucketPlan(a, assess(a).result.plan)).toEqual({
      home_bills: R(13_000),
      daily_needs: R(6_000),
      family: R(2_500),
      loans_emis: R(2_000),
      lifestyle: R(5_000),
    });
  });

  it('unknown is not zero: an unknown answer leaves that bucket without a plan', () => {
    const a = answers({ home: null, emi: null });
    const p = bucketPlan(a, assess(a).result.plan);
    expect(p.home_bills).toBeNull();
    expect(p.loans_emis).toBeNull();
    expect(p.daily_needs).toBe(R(6_000));
    const b = answers({ premium: null });
    expect(bucketPlan(b, assess(b).result.plan).home_bills).toBeNull();
    const c = answers({ salary: null });
    expect(bucketPlan(c, assess(c).result.plan).lifestyle).toBeNull();
  });
});

describe('R3 and R4 PROPOSED: bucket health', () => {
  it('essentials: within plan Healthy, up to 10% over Okay, beyond Low', () => {
    const h = (n: number) =>
      bucketHealth({
        plan: plan10k,
        actual: spent({ daily_needs: n }),
        rollAvailable: R(0),
        saving: noSaving,
      }).buckets.daily_needs;
    expect(h(10_000)).toBe('healthy');
    expect(h(11_000)).toBe('okay');
    expect(
      bucketHealth({
        plan: plan10k,
        actual: { ...spent({}), daily_needs: paise(11_000_01) },
        rollAvailable: R(0),
        saving: noSaving,
      }).buckets.daily_needs,
    ).toBe('low');
  });

  it('lifestyle: within plan Healthy; covered by the Roll Okay; beyond the Roll Low (D5)', () => {
    const h = (n: number) =>
      bucketHealth({
        plan: plan10k,
        actual: spent({ lifestyle: n }),
        rollAvailable: R(2_000),
        saving: noSaving,
      }).buckets.lifestyle;
    expect([h(5_000), h(7_000), h(7_001)]).toEqual(['healthy', 'okay', 'low']);
  });

  it('saved: at least 100% of planned saving Healthy, 75% Okay, below Low', () => {
    const s = (deposited: Paise, planned: Paise | null) =>
      bucketHealth({
        plan: plan10k,
        actual: spent({}),
        rollAvailable: R(0),
        saving: { planned, deposited },
      }).saved;
    expect(s(R(10_000), R(10_000))).toBe('healthy');
    expect(s(R(7_500), R(10_000))).toBe('okay');
    expect(s(R(7_499), R(10_000))).toBe('low');
    expect(s(R(500), R(0))).toBe('none_planned');
    expect(s(R(500), null)).toBe('unavailable');
  });

  it('without a quiz plan, or with a bucket unknown, health is unavailable rather than judged on ₹0', () => {
    const none = bucketHealth({
      plan: null,
      actual: spent({ daily_needs: 1 }),
      rollAvailable: R(0),
      saving: { planned: null, deposited: R(0) },
    });
    expect(Object.values(none.buckets).every((v) => v === 'unavailable')).toBe(true);
    expect(none.saved).toBe('unavailable');
    const partial = bucketHealth({
      plan: { ...plan10k, family: null },
      actual: spent({ family: 1 }),
      rollAvailable: R(0),
      saving: noSaving,
    });
    expect(partial.buckets.family).toBe('unavailable');
    expect(partial.buckets.lifestyle).toBe('healthy');
  });
});

describe('R2 PROPOSED: money set aside in "left until salary"', () => {
  it('Emergency and Investing not yet deposited this cycle; goal deposits count against Investing', () => {
    expect(
      setAsideRemaining({
        emergencyPlanned: R(7_500),
        investingPlanned: R(11_500),
        emergencyDeposited: R(5_000),
        goalDeposited: R(12_000),
      }),
    ).toBe(R(2_500));
  });

  it('is never negative and never more than the two plan lines', () => {
    const p = fc.integer({ min: 0, max: 1_00_00_000 }).map((n) => n as Paise);
    fc.assert(
      fc.property(p, p, p, p, (e, i, ed, gd) => {
        const r = setAsideRemaining({
          emergencyPlanned: e,
          investingPlanned: i,
          emergencyDeposited: ed,
          goalDeposited: gd,
        });
        expect(r).toBeGreaterThanOrEqual(0);
        expect(r).toBeLessThanOrEqual(e + i);
      }),
    );
  });
});

describe('R9 PROPOSED: the lifestyle coin predicate', () => {
  it('Lifestyle within plan at cycle end, without the Roll; never on an unknown plan', () => {
    expect(lifestyleWithinPlan({ planned: R(5_000), actual: R(5_000) })).toBe(true);
    expect(lifestyleWithinPlan({ planned: R(5_000), actual: paise(5_000_01) })).toBe(false);
    expect(lifestyleWithinPlan({ planned: null, actual: R(0) })).toBe(false);
  });
});

describe('R10 PROPOSED: day-map bands against the daily plan', () => {
  const cycle = { start: d('2026-02-01'), end: d('2026-02-28') };
  const perDay = dailyPlanOf({ ...plan10k, daily_needs: R(9_000) }, cycle)!;
  const x = (amount: number, category: 'food' | 'fun' | 'rent' | 'shopping') => ({
    amount: R(amount),
    category,
  });

  it('daily plan = (Daily needs + Lifestyle) ÷ days in the cycle; unknown without both', () => {
    expect(perDay).toBe(R(500));
    expect(dailyPlanOf({ ...plan10k, lifestyle: null }, cycle)).toBeNull();
  });

  it('under 1× light; 1× to 2.5× medium; 2.5× or more dark (keys: contract DayCell.band)', () => {
    expect(dayBand([x(499, 'food')], perDay)).toBe('light');
    expect(dayBand([x(300, 'food'), x(200, 'fun')], perDay)).toBe('medium');
    expect(dayBand([x(1_249, 'fun')], perDay)).toBe('medium');
    expect(dayBand([x(1_250, 'food')], perDay)).toBe('dark');
  });

  it('₹0: no_spend only with a "No spend today" tap, otherwise nothing_logged (CL 33)', () => {
    expect(dayBand([], perDay, {}, { noSpend: true })).toBe('no_spend');
    expect(dayBand([], perDay)).toBe('nothing_logged');
    expect(dayBand([], perDay, {}, { noSpend: false })).toBe('nothing_logged');
  });

  it('a day after today is future', () => {
    expect(dayBand([], perDay, {}, { future: true })).toBe('future');
    expect(dayBand([], null, {}, { future: true, noSpend: true })).toBe('future');
  });

  it('only Daily needs and Lifestyle spend is banded: a rent-only day is light, not grey', () => {
    expect(dayBand([x(15_000, 'rent')], perDay)).toBe('light');
    expect(dayBand([x(5_000, 'shopping')], perDay, { shopping: 'home_bills' })).toBe('light');
  });

  it('DM-1: with no daily plan, the day’s spend is banded by the fixed amounts (SH §12.5, PRD §8.5)', () => {
    expect(DAY_MAP_CONFIG.fixedMediumFrom).toBe(R(300));
    expect(DAY_MAP_CONFIG.fixedDarkFrom).toBe(R(800));
    expect(dayBand([], null, {}, { noSpend: true })).toBe('no_spend');
    expect(dayBand([], null)).toBe('nothing_logged');
    expect(dayBand([x(299, 'food')], null)).toBe('light');
    expect(dayBand([x(300, 'food')], null)).toBe('medium');
    expect(dayBand([x(799, 'fun')], null)).toBe('medium');
    expect(dayBand([x(800, 'food')], null)).toBe('dark');
    // every expense dated that day counts here (engine-spec §13.4 "day spend")
    expect(dayBand([x(200, 'food'), x(150, 'rent')], null)).toBe('medium');
  });
});
