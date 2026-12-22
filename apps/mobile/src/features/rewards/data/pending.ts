/** "+N pending" coins for P-Rewards and the Home coin pill (offline-sync.md §10). */
import { useOutbox, type Outbox } from '@/core/outbox';
import { useLiveOutbox } from '@/features/spends/data/hooks';
import { istToday } from '@/features/spends/model/dates';

import { guessToday, pendingCoins, predictToday } from '../model/pending';
import { unsyncedToday, useWatchPredictions } from './prediction';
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
  const pushed = streak && pushedToday(outbox, streak, today);
  const server = (pushed && outbox?.snapshot<CoinBalance>('coins')?.value) ?? coins;
  const guess =
    !streak || !outbox
      ? 0
      : guessToday({
          streak: pushed ?? streak,
          tasks: server.tasks,
          ...unsyncedToday(outbox, today),
        }).coins;
  return pendingCoins(server.pendingCoins, guess);
}

/** The streak a sync brought back, once it counts today and the loaded `/streak` doesn't yet. */
function pushedToday(outbox: Outbox | null, streak: Streak, today: string): Streak | null {
  const pushed = outbox?.snapshot<Streak>('streak')?.value;
  return pushed?.todayLogged &&
    pushed.lastLoggedDay === today &&
    (streak.lastLoggedDay ?? '') < today
    ? pushed
    : null;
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
  const server = pushedToday(outbox, streak, today) ?? streak;
  const { loggedToday, noSpendToday } = outbox
    ? unsyncedToday(outbox, today)
    : { loggedToday: false, noSpendToday: false };
  const syncing = !server.todayLogged && (loggedToday || noSpendToday);
  if (!syncing) return { current: server.current, syncing: false };
  return {
    current: predictToday({ streak: server, loggedToday, noSpendToday }).streak,
    syncing: true,
  };
}
