import type { CoinBalance as CoinBalanceSchema } from '@paisaroll/contracts';
import {
  COIN_RULES,
  STREAK_WEEK_DAYS,
  type CoinEarnEntry,
  type CoinEntry,
  type LocalDate,
} from '@paisaroll/engine';
import type { z } from 'zod';

type Task = z.infer<typeof CoinBalanceSchema>['tasks'][number];

/**
 * PROPOSED (no doc says which tasks are live; PRD §9.2 says "up to 4 live tasks"): one-time tasks
 * not yet done, then the daily and monthly habits, in this order, first 4 shown. A task whose
 * monthly limit is used up isn't live until next month. Needs product sign-off.
 */
export const TASK_ORDER = [
  'tracker_setup',
  'first_goal',
  'streak_week',
  'no_spend_day',
  'referral',
] as const;
const MAX_TASKS = 4;

/** The live ways to earn for `GET /coins` (PRD §9.2), from the ledger and the current streak. */
export function coinTasks(x: {
  ledger: readonly CoinEntry[];
  today: LocalDate;
  streakCurrent: number;
}): Task[] {
  const earns = x.ledger.filter((e): e is CoinEarnEntry => e.type === 'earn');
  const month = x.today.slice(0, 7);
  // Earns still standing: one whose coins were all taken back no longer counts towards a monthly
  // limit; one partly spent before the reversal still does (CL 75; engine `earn`).
  const takenBack = new Map<string, number>();
  for (const e of x.ledger) {
    if (e.type === 'reverse') takenBack.set(e.ref, (takenBack.get(e.ref) ?? 0) - e.amount);
  }
  const stands = (e: CoinEarnEntry) => (takenBack.get(e.id) ?? 0) < e.amount;
  const standingThisMonth = (reason: string) =>
    earns.filter((e) => e.reason === reason && e.on.startsWith(month) && stands(e)).length;
  const today = (reason: string) => earns.find((e) => e.reason === reason && e.on === x.today);
  const ever = (reason: string) => earns.some((e) => e.reason === reason);

  const tasks: Task[] = [];
  for (const reason of TASK_ORDER) {
    const coins = COIN_RULES[reason].coins;
    const earnedToday = today(reason);
    if (reason === 'tracker_setup' || reason === 'first_goal') {
      if (!ever(reason)) tasks.push({ reason, coins, state: 'available', progress: null });
    } else if (reason === 'streak_week') {
      tasks.push(
        earnedToday
          ? {
              reason,
              coins: earnedToday.amount,
              state: 'earned',
              progress: { done: STREAK_WEEK_DAYS, total: STREAK_WEEK_DAYS },
            }
          : {
              reason,
              coins,
              state: x.streakCurrent > 0 ? 'in_progress' : 'available',
              progress: { done: x.streakCurrent % STREAK_WEEK_DAYS, total: STREAK_WEEK_DAYS },
            },
      );
    } else {
      const total = COIN_RULES[reason].perMonth;
      const done = standingThisMonth(reason);
      if (earnedToday) {
        tasks.push({
          reason,
          coins: earnedToday.amount,
          state: 'earned',
          progress: { done, total },
        });
      } else if (done < total) {
        tasks.push({ reason, coins, state: 'available', progress: { done, total } });
      }
    }
  }
  return tasks.slice(0, MAX_TASKS);
}
