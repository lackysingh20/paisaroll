/**
 * Rewards from the server (`GET /coins`, `/streak`, `/badges`, `/themes`, `/coins/history`), all
 * server-authoritative (offline-sync §10). The last copy is kept for offline reads: the coin history
 * in the encrypted database, the rest in memory.
 */
import { unwrap } from '@/core/api';
import { memoryCache, useRemote, useSnapshotCache } from '@/features/spends/data/remote';

import type { CoinBalance, CoinEntry, PendingCoin, Rewards, Theme } from '../model/rewards';

const rewardsCache = memoryCache<Rewards>('rewards');
const pendingCache = memoryCache<PendingCoin[]>('rewards:pending');
const themesCache = memoryCache<{ themes: Theme[]; coins: CoinBalance }>('rewards:themes');

/** Coins, streak and badges in one read: P-Rewards and its sheets share it. */
export function useRewards() {
  return useRemote(
    'rewards',
    async (api) => {
      const [coins, streak, badges] = await Promise.all([
        unwrap(api.GET('/coins')),
        unwrap(api.GET('/streak')),
        unwrap(api.GET('/badges')),
      ]);
      return { coins, streak, badges: badges.badges };
    },
    rewardsCache,
  );
}

export function useThemes() {
  return useRemote(
    'rewards:themes',
    async (api) => {
      const [themes, coins] = await Promise.all([
        unwrap(api.GET('/themes')),
        unwrap(api.GET('/coins')),
      ]);
      return { themes: themes.themes, coins };
    },
    themesCache,
  );
}

export interface HistoryPage {
  entries: CoinEntry[];
  nextCursor: string | null;
}

export function useCoinHistory() {
  return useRemote<HistoryPage>(
    'rewards:history',
    (api) => unwrap(api.GET('/coins/history')),
    useSnapshotCache('coinHistory'),
  );
}

/** Referral coins held for review (`GET /coins/pending`), newest first. Not in the balance. */
export function usePendingCoinItems() {
  return useRemote<PendingCoin[]>(
    'rewards:pending',
    (api) => unwrap(api.GET('/coins/pending')).then((r) => r.items),
    pendingCache,
  );
}
