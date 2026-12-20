/** Goals from the server (`/goals`), with the list kept as the `goals` snapshot for offline reads. */
import { useMemo } from 'react';

import { unwrap } from '@/core/api';
import { useOutbox } from '@/core/outbox';
import { NETWORK_ERROR, type ErrorShown } from '@/core/telemetry/screens';
import { useRemote, type RemoteCache, type RemoteState } from '@/features/spends/data/remote';

import type { Goal, GoalDeposit } from '../model/goals';

export function useGoals() {
  const outbox = useOutbox();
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

/**
 * What a load drawn as an error says for `error_shown`: the code, with `retryable` from the HTTP
 * status (`RemoteState`'s `failure`).
 */
export function remoteErrorShown(state: RemoteState<unknown>): ErrorShown | null {
  if (state.kind === 'offline') return NETWORK_ERROR;
  return state.kind === 'error' ? state.failure : null;
}
