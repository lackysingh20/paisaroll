/** "+N pending" coins for P-Rewards and the Home coin pill (offline-sync.md §10). */
import { useOutbox } from '@/core/outbox';
import { useLiveOutbox } from '@/features/spends/data/hooks';
import { istToday } from '@/features/spends/model/dates';

import { guessToday, pendingCoins, predictToday } from '../model/pending';
import { useWatchPredictions } from './prediction';
import type { CoinBalance, Streak } from '../model/rewards';

/** Pending coins: the server's held coins plus the phone's guess for today; 0 when none. */
export function usePendingCoins(
  coins: Pick<CoinBalance, 'pendingCoins' | 'tasks'> | null,
  streak: Streak | null,
  now: () => number = Date.now,
): number {
  const outbox = useLiveOutbox(useOutbox());
  useWatchPredictions();
  if (!coins) return 0;
  const today = istToday(now());
  const entries = outbox?.listEntries({ from: today, to: today }) ?? [];
  const noSpendToday = outbox?.isNoSpendMarked(today) ?? false;
  const guess = !streak
    ? 0
    : guessToday({
        streak,
        tasks: coins.tasks,
        loggedToday: entries.length > 0,
        spentToday: entries.some((e) => e.type === 'expense'),
        noSpendToday,
      }).coins;
  return pendingCoins(coins.pendingCoins, guess);
}

export interface PendingStreak {
  current: number;
  /** Today is logged on this phone, but the server hasn't counted it yet. */
  syncing: boolean;
}

/**
 * The streak to show while today's entry or "No spend today" mark is on the phone and the server
 * hasn't counted it (offline-sync.md §10 row 1): the engine's guess, marked as syncing. `null` until
 * the server's streak has loaded.
 */
export function usePendingStreak(
  streak: Streak | null,
  now: () => number = Date.now,
): PendingStreak | null {
  const outbox = useLiveOutbox(useOutbox());
  if (!streak) return null;
  const today = istToday(now());
  const loggedToday = (outbox?.listEntries({ from: today, to: today }).length ?? 0) > 0;
  const noSpendToday = outbox?.isNoSpendMarked(today) ?? false;
  const syncing = !streak.todayLogged && (loggedToday || noSpendToday);
  if (!syncing) return { current: streak.current, syncing: false };
  return { current: predictToday({ streak, loggedToday, noSpendToday }).streak, syncing: true };
}
