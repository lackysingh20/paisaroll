import type { UseInfiniteQueryResult } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { ApiError } from '../api/client';
import { ErrorView } from './ui';

/** Cursor paging shared by the queues and the audit log (admin contract `nextCursor`). */
export const nextCursor = (last: { nextCursor: string | null }) => last.nextCursor ?? undefined;

/**
 * The next page, under the rows already shown. When it fails, the rows stay and only that page is
 * asked for again; a list shows its own error for anything else (`isError && !isFetchNextPageError`).
 * A page refused twice (400) is a place in the list the api no longer takes, so the next "Try again"
 * starts the list over.
 */
export function LoadMore({ query }: { query: UseInfiniteQueryResult }) {
  const end = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  const refusedOnce = useRef(false);
  const { isFetchNextPageError: failed, hasNextPage: more, isFetchingNextPage: loading } = query;
  const refused = query.error instanceof ApiError && query.error.status === 400;

  // The button pressed goes away with the last page or an error. Keep the keyboard at the end of
  // the list; otherwise it falls back to the top of the page.
  useEffect(() => {
    if (!pressed.current || loading) return;
    pressed.current = false;
    if (document.activeElement === document.body) end.current?.focus();
  }, [loading, query.dataUpdatedAt, query.errorUpdatedAt]);

  function load() {
    if (loading) return;
    pressed.current = true;
    void query.fetchNextPage();
  }
  return (
    <div ref={end} tabIndex={-1}>
      {failed ? (
        <ErrorView
          error={query.error}
          onRetry={() => {
            if (refused && refusedOnce.current) {
              refusedOnce.current = false;
              void query.refetch();
            } else {
              refusedOnce.current = refused;
              load();
            }
          }}
        />
      ) : more ? (
        <button
          type="button"
          aria-disabled={loading}
          onClick={() => {
            refusedOnce.current = false;
            load();
          }}
        >
          {loading ? 'Loading…' : 'Load more'}
        </button>
      ) : null}
    </div>
  );
}
