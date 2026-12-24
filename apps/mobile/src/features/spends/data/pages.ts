/**
 * Lists the server sends a page at a time (api.md rule 9). `usePages` is `useRemote` for a list that
 * loads more as the member scrolls; `everyPage` reads a whole list, for what needs all of it.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { ApiClient } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';

import { loadFailure, sessionCheck, useRemote, type RemoteCache, type RemoteState } from './remote';

export interface Page<Row> {
  rows: Row[];
  nextCursor: string | null;
}

export type MoreState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | Extract<RemoteState<never>, { kind: 'offline' | 'error' }>;

export async function everyPage<Row>(
  load: (cursor?: string) => Promise<Page<Row>>,
): Promise<Row[]> {
  let page = await load();
  const rows = [...page.rows];
  while (page.nextCursor) {
    page = await load(page.nextCursor);
    rows.push(...page.rows);
  }
  return rows;
}

/** Rows shown, then the ones of the next page that aren't shown yet: a row can move between reads. */
export function joinRows<Row>(shown: Row[], next: Row[], idOf: (row: Row) => string): Row[] {
  const have = new Set(shown.map(idOf));
  return [...shown, ...next.filter((row) => !have.has(idOf(row)))];
}

/**
 * Reads the next page, once at a time; `more` says how it went. After a failure only `loadMore`
 * (Try again) asks again, so scrolling, which calls `nearEnd`, doesn't repeat it.
 */
export function useMore(hasMore: boolean, readNext: () => Promise<void>) {
  const [more, setMore] = useState<MoreState>({ kind: 'idle' });
  const loading = useRef(false);

  async function loadMore() {
    if (!hasMore || loading.current) return;
    loading.current = true;
    setMore({ kind: 'loading' });
    try {
      await readNext();
      setMore({ kind: 'idle' });
    } catch (e) {
      setMore(loadFailure(e));
    }
    loading.current = false;
  }

  return {
    // The failed page has gone from the list with a refresh, or there is no more to read offline.
    more: hasMore ? more : ({ kind: 'idle' } as const),
    loadMore,
    nearEnd: () => {
      if (more.kind === 'idle') void loadMore();
    },
  };
}

/** The saved copy keeps the rows past what was read, so the phone offline shows no less than before. */
function pagesCache<Row>(
  cache: RemoteCache<Row[]>,
  idOf: (row: Row) => string,
): RemoteCache<Page<Row>> {
  return {
    read: () => {
      const rows = cache.read();
      return rows && { rows, nextCursor: null };
    },
    save: ({ rows, nextCursor }) => {
      const saved = nextCursor ? (cache.read() ?? []) : [];
      const last = saved.findIndex((row) => idOf(row) === idOf(rows.at(-1)!));
      cache.save(last < 0 ? rows : joinRows(rows, saved.slice(last + 1), idOf));
    },
  };
}

export function usePages<Row>(
  key: string,
  load: (api: ApiClient, cursor?: string) => Promise<Page<Row>>,
  idOf: (row: Row) => string,
  cache?: RemoteCache<Row[]>,
) {
  const { api } = useSession();
  /** Rows already shown: a refresh reads as many again, so none goes as the member comes back. */
  const read = useRef(0);
  const refreshing = useRef(0);
  const remote = useRemote<Page<Row>>(
    key,
    async (client) => {
      refreshing.current++;
      try {
        let page = await load(client);
        while (page.nextCursor && page.rows.length < read.current) {
          const next = await load(client, page.nextCursor);
          page = { rows: joinRows(page.rows, next.rows, idOf), nextCursor: next.nextCursor };
        }
        return page;
      } finally {
        refreshing.current--;
      }
    },
    useMemo(() => cache && pagesCache(cache, idOf), [cache, idOf]),
  );
  const pages = remote.state.kind === 'ready' ? remote.state.data : null;
  const shown = useRef(pages);
  useEffect(() => {
    shown.current = pages;
  });

  async function readNext(): Promise<void> {
    const from = shown.current;
    if (!from?.nextCursor) return;
    const sameSession = sessionCheck();
    const next = await load(api, from.nextCursor);
    if (!sameSession()) return;
    // The list changed meanwhile: this page may not follow it.
    if (shown.current !== from) return readNext();
    const rows = joinRows(from.rows, next.rows, idOf);
    read.current = rows.length;
    remote.set({ rows, nextCursor: next.nextCursor });
    // `set` drops a refresh on its way, so ask again.
    if (refreshing.current > 0) remote.refresh();
  }

  const { set } = remote;
  const update = useCallback(
    (change: (rows: Row[]) => Row[]) => {
      if (shown.current) set({ ...shown.current, rows: change(shown.current.rows) });
    },
    [set],
  );

  const state: RemoteState<Row[]> =
    remote.state.kind === 'ready'
      ? { ...remote.state, data: remote.state.data.rows }
      : remote.state;
  return {
    state,
    refresh: remote.refresh,
    /** Changes the rows shown; the pages still to read stay. */
    update,
    /** Whether these are all the rows there are, as far as the phone knows. */
    complete: pages !== null && !pages.nextCursor,
    ...useMore(!!pages?.nextCursor, readNext),
  };
}
