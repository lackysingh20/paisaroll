import type { UseInfiniteQueryResult } from '@tanstack/react-query';

/** Cursor paging shared by the queues and the audit log (admin contract `nextCursor`). */
export const nextCursor = (last: { nextCursor: string | null }) => last.nextCursor ?? undefined;

export function LoadMore({ query }: { query: UseInfiniteQueryResult }) {
  if (!query.hasNextPage) return null;
  return (
    <button
      type="button"
      onClick={() => void query.fetchNextPage()}
      disabled={query.isFetchingNextPage}
    >
      {query.isFetchingNextPage ? 'Loading…' : 'Load more'}
    </button>
  );
}
