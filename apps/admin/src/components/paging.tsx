import type { UseInfiniteQueryResult } from '@tanstack/react-query';
import { ErrorView } from './ui';

/** Cursor paging shared by the queues and the audit log (admin contract `nextCursor`). */
export const nextCursor = (last: { nextCursor: string | null }) => last.nextCursor ?? undefined;

/**
 * The next page, under the rows already shown. When it fails, the rows stay and only that page is
 * asked for again; a list shows its own error for anything else (`isError && !isFetchNextPageError`).
 */
export function LoadMore({ query }: { query: UseInfiniteQueryResult }) {
  if (query.isFetchNextPageError) {
    return <ErrorView error={query.error} onRetry={() => void query.fetchNextPage()} />;
  }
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
