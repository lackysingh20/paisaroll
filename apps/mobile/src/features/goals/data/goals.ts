/** Goals from the server (`/goals`), with the list kept as the `goals` snapshot for offline reads. */
import { useMemo } from 'react';

import { unwrap } from '@/core/api';
import { useEntriesOutbox } from '@/features/spends/data/outbox';
import { useRemote, type RemoteCache } from '@/features/spends/data/remote';

import type { Goal, GoalDeposit } from '../model/goals';

export function useGoals() {
  const outbox = useEntriesOutbox();
  const cache = useMemo<RemoteCache<Goal[]> | undefined>(
    () =>
      outbox
        ? {
            read: () => outbox.snapshot<Goal[]>('goals')?.value,
            save: (goals) => outbox.saveSnapshot('goals', goals),
          }
        : undefined,
    [outbox],
  );
  return useRemote('goals', (api) => unwrap(api.GET('/goals')).then((r) => r.goals), cache);
}

/** Deposits and withdrawals, newest first. Not kept offline. */
export function useGoalDeposits(id: string) {
  return useRemote<GoalDeposit[]>(`deposits:${id}`, (api) =>
    unwrap(api.GET('/goals/{id}/deposits', { params: { path: { id } } })).then((r) => r.deposits),
  );
}
