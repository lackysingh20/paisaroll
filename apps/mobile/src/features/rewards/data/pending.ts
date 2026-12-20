/** "+N pending" coins for P-Rewards and the Home coin pill (offline-sync.md §10). */
import { useOutbox } from '@/core/outbox';
import { useLiveOutbox } from '@/features/spends/data/hooks';
import { istToday } from '@/features/spends/model/dates';

import { pendingCoins, predictToday } from '../model/pending';
import { useWatchPredictions } from './prediction';
import type { CoinBalance, Streak } from '../model/rewards';

/** Pending coins: the server's held coins plus the phone's guess for today; 0 when none. */
export function usePendingCoins(
  coins: Pick<CoinBalance, 'pendingCoins'> | null,
  streak: Streak | null,
  now: () => number = Date.now,
): number {
  const outbox = useLiveOutbox(useOutbox());
  useWatchPredictions();
  if (!coins) return 0;
  const today = istToday(now());
  const guess = streak
    ? predictToday({
        streak,
        loggedToday: (outbox?.listEntries({ from: today, to: today }).length ?? 0) > 0,
        noSpendToday: outbox?.isNoSpendMarked(today) ?? false,
      }).coins
    : 0;
  return pendingCoins(coins.pendingCoins, guess);
}
