/**
 * Bucket plan, health, money set aside and the lifestyle coin rule (R1–R4, R9, R10; SH §12.1,
 * §12.5, §10.7, §13.3 re-based on PaisaRoll's buckets, master plan §2.3).
 */
import { amount, type PublicPlan, type QuizAnswers } from '../assessment';
import {
  BUCKET_IDS,
  bucketOf,
  type BucketId,
  type BucketRemaps,
  type CategoryId,
} from '../categories';
import { daysBetween } from '../dates';
import { paise, type Paise } from '../money';
import { DAY_MAP_CONFIG, HEALTH_CONFIG } from './config';
import { total, type CycleSpan } from './cycle';

/** Each bucket's monthly plan; null when the quiz answer behind it is unknown. */
export type BucketPlan = Record<BucketId, Paise | null>;

/**
 * R1 PROPOSED: Home & Bills = home and bills + insurance premium; Daily needs, Family and Loans &
 * EMIs as answered; Lifestyle = the plan's Lifestyle line (unknown without a salary).
 */
export function bucketPlan(answers: QuizAnswers, plan: PublicPlan): BucketPlan {
  const ex = answers.expenses;
  const home = amount(ex.homeBills);
  const premium = amount(answers.insurance.premium);
  return {
    home_bills: home === null || premium === null ? null : paise(home + premium),
    daily_needs: amount(ex.dailyNeeds),
    family: amount(ex.family),
    loans_emis: amount(ex.emis),
    lifestyle: amount(answers.salary) === null ? null : plan.lifestyle,
  };
}

export type Health = 'healthy' | 'okay' | 'low';

export interface BucketHealthResult {
  /** 'unavailable' when the bucket has no plan (unknown is not zero). */
  buckets: Record<BucketId, Health | 'unavailable'>;
  /** 'none_planned' when the plan saves nothing this cycle: no label is shown. */
  saved: Health | 'unavailable' | 'none_planned';
}

/**
 * R3 PROPOSED: essentials within plan Healthy, up to 10% over Okay, beyond Low. Lifestyle within plan
 * Healthy, over but covered by the Roll Okay, beyond the Roll Low (D5).
 * R4 PROPOSED: goal deposits against planned saving: 100% Healthy, 75% Okay, less Low.
 */
export function bucketHealth(x: {
  plan: BucketPlan | null;
  actual: Record<BucketId, Paise>;
  /** Roll opening + this cycle's contribution. */
  rollAvailable: Paise;
  saving: { planned: Paise | null; deposited: Paise };
}): BucketHealthResult {
  const c = HEALTH_CONFIG;
  const one = (b: BucketId): Health | 'unavailable' => {
    const planned = x.plan?.[b] ?? null;
    const actual = x.actual[b];
    if (planned === null) return 'unavailable';
    if (actual <= planned) return 'healthy';
    if (b === 'lifestyle') return actual - planned <= x.rollAvailable ? 'okay' : 'low';
    return actual * 10_000 <= planned * (10_000 + c.essentialsOkayOverBps) ? 'okay' : 'low';
  };
  const { planned, deposited } = x.saving;
  const saved =
    planned === null
      ? 'unavailable'
      : planned === 0
        ? 'none_planned'
        : deposited * 10_000 >= planned * c.savedHealthyBps
          ? 'healthy'
          : deposited * 10_000 >= planned * c.savedOkayBps
            ? 'okay'
            : 'low';
  return {
    buckets: Object.fromEntries(
      BUCKET_IDS.map((b) => [b, one(b)]),
    ) as BucketHealthResult['buckets'],
    saved,
  };
}

/**
 * R2 PROPOSED: the plan's Emergency and Investing amounts not yet deposited this cycle. Deposits to
 * custom goals count against Investing. The Roll stays in "left until salary": it is spending money.
 */
export function setAsideRemaining(x: {
  emergencyPlanned: Paise;
  investingPlanned: Paise;
  emergencyDeposited: Paise;
  goalDeposited: Paise;
}): Paise {
  return paise(
    Math.max(0, x.emergencyPlanned - x.emergencyDeposited) +
      Math.max(0, x.investingPlanned - x.goalDeposited),
  );
}

/** R9 PROPOSED: Lifestyle within plan at cycle end, without drawing on the Roll. */
export function lifestyleWithinPlan(x: { planned: Paise | null; actual: Paise }): boolean {
  return x.planned !== null && x.actual <= x.planned;
}

/** R10 PROPOSED: (Daily needs + Lifestyle plan) ÷ days in the cycle; null if either is unknown. */
export function dailyPlanOf(plan: BucketPlan, cycle: CycleSpan): Paise | null {
  const parts = DAY_MAP_CONFIG.buckets.map((b) => plan[b]);
  if (parts.includes(null)) return null;
  const sum = parts.reduce<number>((s, p) => s + p!, 0);
  return paise(Math.floor(sum / (daysBetween(cycle.start, cycle.end) + 1)));
}

/** The contract's `DayCell.band` keys (owner, 2026-12-10). */
export type DayBand = 'no_spend' | 'nothing_logged' | 'light' | 'medium' | 'dark' | 'future';

/**
 * A day-map cell (SH §12.5). A day after today is `future`. With no spend, `no_spend` only for a day
 * with a "No spend today" mark, otherwise `nothing_logged`: a day with nothing logged is never a
 * no-spend day (CL 33). R10 PROPOSED: with a daily plan, the day's Daily needs + Lifestyle spend
 * against it: under 1× light, to 2.5× medium, 2.5× or more dark, so a rent-only day is light. With no
 * daily plan (an unknown answer), all of the day's spend against the fixed amounts (SH §12.5).
 */
export function dayBand(
  expenses: readonly { amount: Paise; category: CategoryId }[],
  perDay: Paise | null,
  remaps: BucketRemaps = {},
  day: { noSpend?: boolean; future?: boolean } = {},
): DayBand {
  if (day.future) return 'future';
  const all = total(expenses);
  if (all === 0) return day.noSpend ? 'no_spend' : 'nothing_logged';
  const c = DAY_MAP_CONFIG;
  if (perDay === null)
    return all < c.fixedMediumFrom ? 'light' : all < c.fixedDarkFrom ? 'medium' : 'dark';
  const s = total(expenses.filter((e) => c.buckets.includes(bucketOf(e.category, remaps))));
  if (s === 0 || s * 10_000 < perDay * c.mediumFromBps) return 'light';
  return s * 10_000 < perDay * c.darkFromBps ? 'medium' : 'dark';
}
