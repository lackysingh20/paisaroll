import { useInfiniteQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useId } from 'react';
import { api, unwrap } from '../api/client';
import { LoadMore, nextCursor } from '../components/paging';
import { Empty, ErrorView, Loading, PageHeader } from '../components/ui';
import { formatDateTime, timeLeft } from '../format';
import { PRIVACY_KIND_LABEL, PRIVACY_STATUS_LABEL } from './labels';

type Kind = 'export' | 'delete';

/**
 * A-05 (PRD §13.5): export and deletion requests, oldest due first, with a timer against each
 * limit (export 72 hours, deletion 30 days). Retry, notes and support-recorded withdrawals wait for
 * their routes (CC-1 B).
 */
export function PrivacyQueue({ kind }: { kind: Kind | undefined }) {
  const id = useId();
  const navigate = useNavigate();
  const list = useInfiniteQuery({
    queryKey: ['privacy-requests', kind ?? 'all'],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/admin/privacy/requests', {
          params: {
            query: {
              limit: 25,
              ...(kind ? { kind } : {}),
              ...(pageParam ? { cursor: pageParam } : {}),
            },
          },
        }),
      ),
  });
  const now = new Date();
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      <PageHeader title="Privacy requests">
        <p className="muted">
          Exports are due within 72 hours. Deletions run 30 days after the request.
        </p>
      </PageHeader>
      <div className="filters">
        <label htmlFor={`${id}-kind`}>Show</label>
        <select
          id={`${id}-kind`}
          value={kind ?? ''}
          onChange={(e) =>
            void navigate({
              to: '/privacy-requests',
              search: { kind: (e.target.value || undefined) as Kind | undefined },
            })
          }
        >
          <option value="">All requests</option>
          <option value="export">{PRIVACY_KIND_LABEL.export}</option>
          <option value="delete">{PRIVACY_KIND_LABEL.delete}</option>
        </select>
      </div>
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <ErrorView error={list.error} onRetry={() => void list.refetch()} />
      ) : items.length === 0 ? (
        <Empty>No requests waiting.</Empty>
      ) : (
        <>
          <table>
            <caption className="sr-only">Privacy requests, oldest due first</caption>
            <thead>
              <tr>
                <th scope="col">Request</th>
                <th scope="col">User</th>
                <th scope="col">Status</th>
                <th scope="col">Requested</th>
                <th scope="col">Due</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => {
                const due = timeLeft(r.dueBy, now);
                const open = !['completed', 'cancelled', 'expired'].includes(r.status);
                return (
                  <tr key={r.id}>
                    <td>{PRIVACY_KIND_LABEL[r.kind]}</td>
                    <td>
                      <Link to="/users/$id" params={{ id: r.userId }} search={{ tab: 'privacy' }}>
                        {r.userId.slice(0, 8)}
                      </Link>
                    </td>
                    <td>{PRIVACY_STATUS_LABEL[r.status] ?? r.status}</td>
                    <td>{formatDateTime(r.requestedAt)}</td>
                    <td>
                      {formatDateTime(r.dueBy)}
                      {open ? (
                        <>
                          {' '}
                          <span className={due.overdue ? 'pill pill-error' : 'pill'}>
                            {due.label}
                          </span>
                        </>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <LoadMore query={list} />
        </>
      )}
    </>
  );
}
