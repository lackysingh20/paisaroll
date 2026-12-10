/**
 * Analytics thresholds (SH-BRD §12). Shugyo's rules assumed a 50·30·20 split; master plan §2.3
 * re-bases them on PaisaRoll's buckets. Values marked PROPOSED await business sign-off (the R1–R13
 * table in docs/plans/status/WS-1.md); unmarked values are SH-BRD as written. Internal only: no
 * threshold is ever sent to users (CLAUDE.md product rule 1).
 */
import type { BucketId } from '../categories';
import { paise } from '../money';

/** R13 PROPOSED: fixed spend (rent, bills, EMIs) is left out of the timing and size checks. */
export const FIXED_BUCKETS: readonly BucketId[] = ['home_bills', 'loans_emis'];

export const HEALTH_CONFIG = {
  /** R3 PROPOSED: an essentials bucket up to 10% over its plan is Okay; beyond that, Low. */
  essentialsOkayOverBps: 1_000,
  /** R4 PROPOSED: goal deposits at least 100% of planned saving are Healthy, 75% Okay. */
  savedHealthyBps: 10_000,
  savedOkayBps: 7_500,
} as const;

export const DAY_MAP_CONFIG = {
  /** R10 PROPOSED: the buckets whose spend is banded, and whose plan sets the daily plan. */
  buckets: ['daily_needs', 'lifestyle'] as readonly BucketId[],
  /** R10 PROPOSED: medium from 1× the daily plan, dark from 2.5×. */
  mediumFromBps: 10_000,
  darkFromBps: 25_000,
  /**
   * SH §12.5, PRD §8.5 (`insights.daymap_bands_inr`): with no daily plan, the day's spend is light
   * below ₹300, medium from ₹300, dark from ₹800 (owner, 2026-12-10).
   */
  fixedMediumFrom: paise(300_00),
  fixedDarkFrom: paise(800_00),
} as const;

/** SH §12.6: insights need 10 or more expenses in the cycle. */
export const INSIGHT_MIN_EXPENSES = 10;

export const GOAL_TIP_CONFIG = {
  /** SH §12.6: cut 2 typical spends a week; show only if the goal comes 2 weeks or more sooner. */
  cutsPerWeek: 2,
  minDaysEarlier: 14,
} as const;

export const GRADE_CONFIG = {
  /** Conflict log 32: the first grade needs 3 full cycles. */
  cycles: 3,
  /** SH §12.8: A up to +5% over the usual, B up to +15%, C up to +30%, D beyond. */
  categoryBands: [
    { letter: 'A', maxOverBps: 500 },
    { letter: 'B', maxOverBps: 1_500 },
    { letter: 'C', maxOverBps: 3_000 },
  ],
  points: { A: 4, B: 3, C: 2, D: 1 },
  /** PROPOSED: letters for the spend-weighted average of points, in hundredths; below C is D. */
  overallBands: [
    { letter: 'A', min: 375 },
    { letter: 'A-', min: 350 },
    { letter: 'B+', min: 325 },
    { letter: 'B', min: 275 },
    { letter: 'B-', min: 250 },
    { letter: 'C+', min: 225 },
    { letter: 'C', min: 175 },
  ],
} as const;

export const MONEY_TYPE_CONFIG = {
  /** SH §12.7 step 1. */
  minExpenses: 10,
  minDays: 15,
  /** Step 3: a Saving type at 90% or more of the top strength wins. */
  savingWithinBps: 9_000,
  /** Step 4: after 2 cycles of one type, the 2nd-best takes over at 80% or more of its strength. */
  repeatSecondBps: 8_000,
  /** PROPOSED: strengths stop at 5, so a zero denominator (nothing spent in the last week) is finite. */
  strengthCap: 5,
  /** R5 PROPOSED: goal deposits at least 100% of planned saving. */
  superSaverBps: 10_000,
  comebackDropBps: 1_500,
  weekendRatioBps: 15_000,
  /** R6 PROPOSED: 40% of Lifestyle spend in the first 5 days of the cycle. */
  paydayDays: 5,
  paydayShareBps: 4_000,
  nightFromHour: 22,
  nightShareBps: 3_000,
  earlyDays: 7,
  earlyLastMaxBps: 4_000,
  /** R11 PROPOSED: raised from 30% because PaisaRoll's Food includes groceries. */
  foodieBps: 4_000,
  shopaholicBps: 2_500,
  travellerBps: 2_000,
  autoPayCount: 4,
  autoPayShareBps: 800,
  smallUnder: paise(200_00),
  smallCount: 40,
  /** R12 PROPOSED: of variable spend (R13), so rent never qualifies. */
  bigTicketBps: 2_500,
} as const;
