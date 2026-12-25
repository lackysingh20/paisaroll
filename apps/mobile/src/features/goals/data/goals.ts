/** Goals from the server (`/goals`), with the list kept as the `goals` snapshot for offline reads. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { unwrap, type ApiClient } from '@/core/api';
import { useOutbox, type Outbox, type QueuedDeposit } from '@/core/outbox';
import { useSession } from '@/core/session/SessionProvider';
import { NETWORK_ERROR, type ErrorShown } from '@/core/telemetry/screens';
import { useLiveOutbox } from '@/features/spends/data/hooks';
import { everyPage, usePages, type MoreState, type Page } from '@/features/spends/data/pages';
import {
  loadFailure,
  useRemote,
  useSnapshotCache,
  type RemoteCache,
  type RemoteState,
} from '@/features/spends/data/remote';

import type { Goal, GoalDeposit } from '../model/goals';

const goalsPage = (api: ApiClient, cursor?: string): Promise<Page<Goal>> =>
  unwrap(api.GET('/goals', { params: { query: { cursor } } })).then((r) => ({
    rows: r.goals,
    nextCursor: r.nextCursor,
  }));
const goalId = (goal: Goal) => goal.id;

function useGoalsCache(outbox: Outbox | null) {
  return useMemo<RemoteCache<Goal[]> | undefined>(
    () =>
      outbox
        ? {
            read: () => outbox.snapshot<Goal[]>('goals')?.value,
            save: (goals) => outbox.saveSnapshot('goals', goals),
          }
        : undefined,
    [outbox],
  );
}

/** Every goal, for what needs all of them: one by its id, or whether there are any. */
export function useGoals() {
  const outbox = useOutbox();
  const cache = useGoalsCache(outbox);
  const remote = useRemote('goals', (api) => everyPage((cursor) => goalsPage(api, cursor)), cache);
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

/** P-Goals' list, a page at a time as the member scrolls. */
export function useGoalPages() {
  const outbox = useOutbox();
  const cache = useGoalsCache(outbox);
  const pages = usePages('goals', goalsPage, goalId, cache);
  const { update } = pages;
  // As above, for the goals shown.
  useDepositSynced(
    outbox,
    useCallback(() => {
      const saved = new Map(cache?.read()?.map((g) => [g.id, g]));
      update((goals) => goals.map((g) => saved.get(g.id) ?? g));
    }, [cache, update]),
  );
  return pages;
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

interface DepositPages {
  deposits: GoalDeposit[];
  nextCursor: string | null;
}

/** The newest page, then what was already read past it. New deposits only ever come first. */
function joinPages(first: DepositPages, read: DepositPages | null): DepositPages {
  const last = first.deposits.at(-1)?.id;
  const at = read?.deposits.findIndex((d) => d.id === last) ?? -1;
  if (!read || at < 0) return first;
  return {
    deposits: [...first.deposits, ...read.deposits.slice(at + 1)],
    nextCursor: read.nextCursor,
  };
}

/**
 * Deposits and withdrawals, newest first, a page at a time; the last pages read are kept for offline. `loadMore` reads the
 * next page, if there is one and none is on its way; `more` says how that went.
 */
export function useGoalDeposits(id: string) {
  const outbox = useOutbox();
  const { api } = useSession();
  const page = (cursor?: string) =>
    unwrap(api.GET('/goals/{id}/deposits', { params: { path: { id }, query: { cursor } } }));
  // The saved copy is the plain list, as sync.ts adds a synced deposit to it; offline it has no
  // next page.
  const kept = useSnapshotCache<GoalDeposit[]>(`deposits:${id}`);
  const cache = useMemo<RemoteCache<DepositPages> | undefined>(
    () =>
      kept && {
        read: () => {
          const deposits = kept.read();
          return deposits && { deposits, nextCursor: null };
        },
        save: (pages) => kept.save(pages.deposits),
      },
    [kept],
  );
  const remote = useRemote<DepositPages>(`deposits:${id}`, () => page(), cache);
  useDepositSynced(outbox, remote.refresh);
  const [read, setRead] = useState<DepositPages | null>(null);
  const [more, setMore] = useState<MoreState>({ kind: 'idle' });
  const loading = useRef(false);

  const pages = remote.state.kind === 'ready' ? joinPages(remote.state.data, read) : null;
  const state: RemoteState<GoalDeposit[]> =
    remote.state.kind === 'ready' ? { ...remote.state, data: pages!.deposits } : remote.state;

  async function loadMore() {
    if (!pages?.nextCursor || loading.current) return;
    loading.current = true;
    setMore({ kind: 'loading' });
    try {
      const next = await page(pages.nextCursor);
      setRead({ deposits: [...pages.deposits, ...next.deposits], nextCursor: next.nextCursor });
      setMore({ kind: 'idle' });
    } catch (e) {
      setMore(loadFailure(e));
    }
    loading.current = false;
  }

  return { state, refresh: remote.refresh, more, loadMore };
}

/**
 * What a load drawn as an error says for `error_shown`: the code, with `retryable` from the HTTP
 * status (`RemoteState`'s `failure`).
 */
export function remoteErrorShown(state: RemoteState<unknown>): ErrorShown | null {
  if (state.kind === 'offline') return NETWORK_ERROR;
  return state.kind === 'error' ? state.failure : null;
}
