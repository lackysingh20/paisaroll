/** Goal rules the screens need (PRD §7.2–§7.6). The money maths comes from the engine. */
import {
  dailyTarget,
  GOAL_MILESTONE_REWARD,
  localDate,
  monthlyTarget,
  paise,
  type LocalDate,
} from '@paisaroll/engine';

import type { components } from '@/core/api';

export type Goal = components['schemas']['Goal'];
export type GoalTile = components['schemas']['GoalTile'];
export type CustomTile = Exclude<GoalTile, 'emergency_fund'>;
export type GoalDeposit = components['schemas']['GoalDeposit'];

/** Emergency fund + up to 5 custom goals (PRD §7.6 rule 2). */
export const MAX_CUSTOM_GOALS = 5;
/** ₹500–₹50,00,000 (PRD §7.4). */
export const GOAL_TARGET_MIN = 50_000;
export const GOAL_TARGET_MAX = 500_000_000;
/** "Something else" name, 2–30 characters (PRD §7.4, Proposed there). */
export const NAME_MIN = 2;
export const NAME_MAX = 30;
/** By when: 3 / 6 / 12 months, 6 by default (PRD §7.4). */
export const BY_WHEN_MONTHS = [3, 6, 12] as const;
export const DEFAULT_BY_WHEN = 6;
export const CUSTOM_TILES: readonly CustomTile[] = [
  'new_phone',
  'trip',
  'bike',
  'wedding',
  'education',
  'other',
];

/** The same day n months later; a day past the month's end becomes its last day. */
export function addMonths(d: LocalDate, n: number): LocalDate {
  const y = +d.slice(0, 4);
  const m = +d.slice(5, 7) - 1 + n;
  const year = y + Math.floor(m / 12);
  const month = (((m % 12) + 12) % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(+d.slice(8, 10), last);
  const pad = (v: number) => String(v).padStart(2, '0');
  return localDate(`${year}-${pad(month)}-${pad(day)}`);
}

/** How far the date slider reaches, from next month (interaction-pass.md GD1, Proposed there). */
export const SLIDE_MONTHS = 24;

/** Calendar months from this month to the date's: 3 from any day in December to any day in March. */
export function monthsAhead(today: LocalDate, by: LocalDate): number {
  return (+by.slice(0, 4) - +today.slice(0, 4)) * 12 + (+by.slice(5, 7) - +today.slice(5, 7));
}

/** "Save every month" and "That's about ₹X a day" (PRD §7.4), from the engine. */
export function goalPlan(g: { target: number; saved: number; today: LocalDate; by: LocalDate }): {
  monthly: number;
  daily: number;
} {
  const monthly = monthlyTarget({
    target: paise(g.target),
    saved: paise(g.saved),
    today: g.today,
    by: g.by,
  });
  return { monthly, daily: dailyTarget(monthly) };
}

/** Whole percent, stopping at 100: deposits above the target are allowed (PRD §7.5). */
export function progressPercent(saved: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(100, Math.floor((Math.max(0, saved) * 100) / target));
}

export function targetError(p: number | null): 'required' | 'tooSmall' | 'tooLarge' | null {
  if (p === null) return 'required';
  if (p < GOAL_TARGET_MIN) return 'tooSmall';
  if (p > GOAL_TARGET_MAX) return 'tooLarge';
  return null;
}

export function nameError(name: string): 'required' | 'tooShort' | 'tooLong' | null {
  const n = name.trim().length;
  if (n === 0) return 'required';
  if (n < NAME_MIN) return 'tooShort';
  if (n > NAME_MAX) return 'tooLong';
  return null;
}

/** Add money: ₹1 upwards. Take money out: up to the saved amount (PRD §7.5). */
export function depositError(p: number | null): 'required' | 'tooSmall' | null {
  if (p === null) return 'required';
  return p < 100 ? 'tooSmall' : null;
}

export function withdrawalError(
  p: number | null,
  saved: number,
): 'required' | 'tooSmall' | 'tooLarge' | null {
  return depositError(p) ?? (p !== null && p > saved ? 'tooLarge' : null);
}

export function splitGoals(goals: readonly Goal[]): {
  emergency: Goal | null;
  active: Goal[];
  achieved: Goal[];
} {
  const custom = goals.filter((g) => g.kind === 'custom');
  return {
    emergency: goals.find((g) => g.kind === 'emergency') ?? null,
    active: custom.filter((g) => g.status === 'active'),
    achieved: custom.filter((g) => g.status === 'achieved'),
  };
}

/** Finished goals free their place: "Finish or delete one to add another" (PRD §7.2). */
export function canAddCustomGoal(goals: readonly Goal[]): boolean {
  return splitGoals(goals).active.length < MAX_CUSTOM_GOALS;
}

/**
 * Whether the delete sheet adds "Coins from this goal that you haven't spent will be taken back"
 * (PRD §7.3). The Goal has no coin dates, so this is true whenever the goal could have earned
 * coins (target ₹2,000+ and a milestone reached); request to WS6 in the status file.
 */
export function coinsMayBeTakenBack(goal: Goal): boolean {
  return goal.targetPaise >= GOAL_MILESTONE_REWARD.minTarget && goal.milestonesReached.length > 0;
}

/**
 * The goal card on P-Spends (PRD §6.6 row 3): the emergency fund, or else the active goal nearest
 * its date (goals with no date last). Null when there's no active goal: Spends shows "Set a goal".
 */
export function spendsGoal(goals: readonly Goal[]): Goal | null {
  const { emergency, active } = splitGoals(goals);
  if (emergency?.status === 'active') return emergency;
  const dated = [...active].sort((a, b) =>
    (a.targetDate ?? '9999') < (b.targetDate ?? '9999') ? -1 : 1,
  );
  return dated[0] ?? null;
}

/** P-AddSheet "Add money to a goal" picker (PRD §6.7): active goals, emergency fund first. */
export function depositGoals(goals: readonly Goal[]): Goal[] {
  const { emergency, active } = splitGoals(goals);
  return [...(emergency?.status === 'active' ? [emergency] : []), ...active];
}
