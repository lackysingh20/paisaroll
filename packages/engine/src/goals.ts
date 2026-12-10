/**
 * Goals (SH §10.2, §13.3–13.4): monthly and daily saving targets, milestones, and the anti-fraud
 * checks for the goal reward.
 */
import { daysBetween, type LocalDate } from './dates';
import { paise, roundDivHalfUp, type Paise } from './money';

/** Whole months from today to the goal date; a part month counts as one; at least 1. */
export function monthsLeft(today: LocalDate, by: LocalDate): number {
  const months =
    (+by.slice(0, 4) - +today.slice(0, 4)) * 12 +
    (+by.slice(5, 7) - +today.slice(5, 7)) +
    (+by.slice(8, 10) > +today.slice(8, 10) ? 1 : 0);
  return Math.max(1, months);
}

/** Save every month: (target − saved) ÷ months left, rounded up to the rupee so the goal is met. */
export function monthlyTarget(g: {
  target: Paise;
  saved: Paise;
  today: LocalDate;
  by: LocalDate;
}): Paise {
  const gap = g.target - g.saved;
  if (gap <= 0) return paise(0);
  return paise(Math.ceil(gap / (monthsLeft(g.today, g.by) * 100)) * 100);
}

/** "That's about ₹X a day": monthly ÷ 30, rounded to the rupee. */
export function dailyTarget(monthly: Paise): Paise {
  return paise(roundDivHalfUp(monthly, 3_000) * 100);
}

export const GOAL_MILESTONES = [25, 50, 75, 100] as const;

/** Milestone percentages a deposit takes the goal past (each earns coins once). */
export function milestonesCrossed(before: Paise, after: Paise, target: Paise): number[] {
  return GOAL_MILESTONES.filter((p) => before * 100 < p * target && p * target <= after * 100);
}

/**
 * goal_milestone coins (SH §13.3; PRD §9.9, Proposed there): 25%, 50% and 75%, and only for a target
 * of ₹2,000 or more. 100% earns the goal reward (with its own checks) and the badge instead.
 */
export const GOAL_MILESTONE_REWARD = {
  milestones: [25, 50, 75],
  /** PROPOSED (PRD §9.9): the same floor as the goal reward. */
  minTarget: paise(2_000_00),
} as const;

/** The milestones a deposit crosses that earn goal_milestone coins. */
export function milestoneRewards(before: Paise, after: Paise, target: Paise): number[] {
  if (target < GOAL_MILESTONE_REWARD.minTarget) return [];
  return milestonesCrossed(before, after, target).filter((p) =>
    (GOAL_MILESTONE_REWARD.milestones as readonly number[]).includes(p),
  );
}

/** SH §13.4 thresholds for the goal-achieved reward. */
export const GOAL_REWARD_RULES = {
  minGoalAgeDays: 30,
  minTarget: paise(2_000_00),
  minDeposits: 4,
  balanceMaxAgeDays: 7,
  reversalWindowDays: 30,
} as const;

export type GoalRewardFailure =
  | 'goal_too_new'
  | 'target_too_small'
  | 'too_few_deposits'
  | 'balance_not_recent'
  | 'balance_below_goal';

/**
 * The goal reward is given only if every check passes. Deposits on the same day count once, so
 * one deposit can't be split to pass the 4-deposit check.
 */
export function goalRewardCheck(x: {
  goalCreatedOn: LocalDate;
  target: Paise;
  depositDates: readonly LocalDate[];
  balance: { amount: Paise; setOn: LocalDate };
  today: LocalDate;
}): { eligible: boolean; failed: GoalRewardFailure[] } {
  const r = GOAL_REWARD_RULES;
  const failed: GoalRewardFailure[] = [];
  if (daysBetween(x.goalCreatedOn, x.today) < r.minGoalAgeDays) failed.push('goal_too_new');
  if (x.target < r.minTarget) failed.push('target_too_small');
  if (new Set(x.depositDates).size < r.minDeposits) failed.push('too_few_deposits');
  if (daysBetween(x.balance.setOn, x.today) > r.balanceMaxAgeDays)
    failed.push('balance_not_recent');
  if (x.balance.amount < x.target) failed.push('balance_below_goal');
  return { eligible: failed.length === 0, failed };
}

/** Deleting the goal or lowering its target within 30 days of the reward reverses it. */
export function rewardReversalDue(rewardOn: LocalDate, changedOn: LocalDate): boolean {
  return daysBetween(rewardOn, changedOn) <= GOAL_REWARD_RULES.reversalWindowDays;
}
