/** Goals from the server (`/goals`), with the list kept as the `goals` snapshot for offline reads. */
import { useCallback, useEffect, useMemo } from 'react';

import { unwrap } from '@/core/api';
import { useOutbox, type Outbox, type QueuedDeposit } from '@/core/outbox';
import { NETWORK_ERROR, type ErrorShown } from '@/core/telemetry/screens';
import { useLiveOutbox } from '@/features/spends/data/hooks';
import {
  useRemote,
  useSnapshotCache,
  type RemoteCache,
  type RemoteState,
} from '@/features/spends/data/remote';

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
  const remote = useRemote('goals', (api) => unwrap(api.GET('/goals')).then((r) => r.goals), cache);
  const { set } = remote;
  // The sync saves the goal it gets back, so its new amount shows as the pending line goes.
  useDepositSynced(
    outbox,
    useCallback(() => {
      const goals = cache?.read();
      if (goals) set(goals);
    }, [cache, set]),
  );
  return remote;
}

/** Deposits waiting to sync or refused, for every goal, oldest first (conflict-log 103). */
export function useQueuedDeposits(): QueuedDeposit[] {
  return useLiveOutbox(useOutbox())?.queuedDeposits() ?? [];
}

/** Calls back when a waiting deposit has been answered by the server. */
function useDepositSynced(outbox: Outbox | null, onSynced: () => void) {
  useEffect(() => {
    if (!outbox) return;
    const waiting = () => outbox.queuedDeposits().filter((d) => d.syncState === 'pending').length;
    let before = waiting();
    return outbox.subscribe(() => {
      const after = waiting();
      if (after < before) onSynced();
      before = after;
    });
  }, [outbox, onSynced]);
}

/** Deposits and withdrawals, newest first, with the last copy kept for offline. */
export function useGoalDeposits(id: string) {
  const outbox = useOutbox();
  const remote = useRemote<GoalDeposit[]>(
    `deposits:${id}`,
    (api) =>
      unwrap(api.GET('/goals/{id}/deposits', { params: { path: { id } } })).then((r) => r.deposits),
    useSnapshotCache(`deposits:${id}`),
  );
  useDepositSynced(outbox, remote.refresh);
  return remote;
}

/**
 * What a load drawn as an error says for `error_shown`: the code, with `retryable` from the HTTP
 * status (`RemoteState`'s `failure`).
 */
export function remoteErrorShown(state: RemoteState<unknown>): ErrorShown | null {
  if (state.kind === 'offline') return NETWORK_ERROR;
  return state.kind === 'error' ? state.failure : null;
}
