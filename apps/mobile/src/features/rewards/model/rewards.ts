/** Rewards rules for the screens (PRD §9). Coin amounts and freeze limits come from the engine. */
import { COIN_RULES, FREEZE } from '@paisaroll/engine';

import type { components } from '@/core/api';
import { istToday } from '@/features/spends/model/dates';

export type CoinBalance = components['schemas']['CoinBalance'];
export type Streak = components['schemas']['Streak'];
export type CoinEntry = components['schemas']['CoinEntry'];
export type BadgeKey = components['schemas']['BadgeKey'];
export type Theme = components['schemas']['Theme'];
export type ThemeKey = components['schemas']['ThemeKey'];
export type CoinTask = CoinBalance['tasks'][number];
export interface BadgeItem {
  badge: BadgeKey;
  earnedAt: string | null;
}
export interface Rewards {
  coins: CoinBalance;
  streak: Streak;
  badges: BadgeItem[];
}

/** PRD §9.7 table order. */
export const BADGE_ORDER: readonly BadgeKey[] = [
  'goal_achiever',
  'streak_7',
  'no_spend_hero',
  'saver_10k',
  'a_grade',
  'squad_builder',
];

export function isBadgeKey(code: string): code is BadgeKey {
  return (BADGE_ORDER as readonly string[]).includes(code);
}

export function sortBadges(badges: BadgeItem[]): BadgeItem[] {
  return [...badges].sort((a, b) => BADGE_ORDER.indexOf(a.badge) - BADGE_ORDER.indexOf(b.badge));
}

/** PRD §9.9 earn table, every rule with its coins. */
export const EARN_WAYS = (Object.keys(COIN_RULES) as (keyof typeof COIN_RULES)[]).map((reason) => ({
  reason,
  coins: COIN_RULES[reason].coins as number,
}));

export function coinsNeeded(price: number, balance: number): number {
  return Math.max(0, price - balance);
}

export type FreezeBlock =
  { kind: 'maxHeld'; max: number } | { kind: 'needMore'; more: number; cost: number } | null;

/** Why a freeze can't be bought now (PRD §9.5 rule 7), or null when it can. */
export function freezeBlock(freezesHeld: number, balance: number): FreezeBlock {
  if (freezesHeld >= FREEZE.maxHeld) return { kind: 'maxHeld', max: FREEZE.maxHeld };
  const more = coinsNeeded(FREEZE.costCoins, balance);
  return more > 0 ? { kind: 'needMore', more, cost: FREEZE.costCoins } : null;
}

export type TaskChip =
  | { kind: 'earned'; count: number }
  | { kind: 'daysLeft'; count: number }
  | { kind: 'inProgress' }
  | { kind: 'reward'; count: number };

/** PRD §9.2 chips: "Earned 20", "2 days left" (the weekly streak counts days), "In progress". */
export function taskChip(task: CoinTask): TaskChip {
  if (task.state === 'earned') return { kind: 'earned', count: task.coins };
  if (task.state === 'in_progress') {
    if (task.reason === 'streak_week' && task.progress)
      return { kind: 'daysLeft', count: Math.max(0, task.progress.total - task.progress.done) };
    return { kind: 'inProgress' };
  }
  return { kind: 'reward', count: task.coins };
}

/** A date or timestamp as day, month and (only when not this year) year, in IST. */
export function dayMonth(
  value: string,
  today: string,
): { day: number; month: number; year: number | null } {
  const d = value.length > 10 ? istToday(Date.parse(value)) : value;
  const year = +d.slice(0, 4);
  return {
    day: +d.slice(8, 10),
    month: +d.slice(5, 7),
    year: d.slice(0, 4) === today.slice(0, 4) ? null : year,
  };
}
