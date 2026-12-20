/** "+N pending" coins for P-Rewards and the Home coin pill (offline-sync.md §10). */
import { useOutbox } from '@/core/outbox';
import { useLiveOutbox } from '@/features/spends/data/hooks';
import { istToday } from '@/features/spends/model/dates';

import { pendingCoins, predictToday } from '../model/pending';
import { useWatchPredictions } from './prediction';
import { predictedPending, type CoinBalance, type Streak } from '../model/rewards';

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
  // Once the server counts today as logged, only today's "No spend today" coins can still be owed,
  // read from the server's task (batch 2's rule); before that, the engine's guess for the day.
  const guess = !streak
    ? 0
    : streak.todayLogged
      ? predictedPending({
          tasks: coins.tasks,
          noSpendToday,
          spentToday: entries.some((e) => e.type === 'expense'),
        })
      : predictToday({ streak, loggedToday: entries.length > 0, noSpendToday }).coins;
  return pendingCoins(coins.pendingCoins, guess);
}
