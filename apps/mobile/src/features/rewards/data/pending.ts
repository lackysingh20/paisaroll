/** "+N pending" coins for P-Rewards and the Home coin pill (offline-sync.md §10). */
import { useOutbox, type Outbox } from '@/core/outbox';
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
  /** Today is saved on this phone, but not yet synced to the server. */
  syncing: boolean;
}

/**
 * The streak to show while today's entry or "No spend today" mark is on the phone and not yet synced
 * (offline-sync.md §10 row 1): the engine's guess, marked as syncing. Once synced, the server's
 * streak wins, even when its day isn't the phone's (journeys J18). `null` until the server's streak
 * has loaded.
 */
export function usePendingStreak(
  streak: Streak | null,
  now: () => number = Date.now,
): PendingStreak | null {
  const outbox = useLiveOutbox(useOutbox());
  if (!streak) return null;
  const today = istToday(now());
  // A sync brings the streak back with it, before the screen reads `/streak` again.
  const pushed = outbox?.snapshot<Streak>('streak')?.value;
  const server =
    pushed?.todayLogged && pushed.lastLoggedDay === today && (streak.lastLoggedDay ?? '') < today
      ? pushed
      : streak;
  const loggedToday =
    outbox?.listEntries({ from: today, to: today }).some((e) => e.syncState === 'pending') ?? false;
  const noSpendToday = outbox !== null && outbox.isNoSpendMarked(today) && hasUnsynced(outbox);
  const syncing = !server.todayLogged && (loggedToday || noSpendToday);
  if (!syncing) return { current: server.current, syncing: false };
  return {
    current: predictToday({ streak: server, loggedToday, noSpendToday }).streak,
    syncing: true,
  };
}

/**
 * PROPOSED: the outbox doesn't say whether one mark has synced, only whether anything still waits,
 * so another unsynced change keeps a synced mark "syncing" until it goes too (request to WS3).
 */
function hasUnsynced(outbox: Outbox): boolean {
  const { pending, stuck } = outbox.status();
  return pending + stuck > 0;
}
