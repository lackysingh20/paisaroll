import { useInfiniteQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useId } from 'react';
import { api, unwrap } from '../api/client';
import { LoadMore, nextCursor } from '../components/paging';
import { Empty, ErrorView, Loading, PageHeader } from '../components/ui';
import { formatDateTime, timeLeft } from '../format';
import { PRIVACY_KIND_LABEL, PRIVACY_STATUS_LABEL } from './labels';

type Kind = 'export' | 'delete';

export const PRIVACY_STATUSES = [
  'queued',
  'processing',
  'scheduled',
  'ready',
  'expired',
  'cancelled',
  'completed',
] as const;
export type PrivacyStatus = (typeof PRIVACY_STATUSES)[number];

/** Clock still running: export not ready yet, or deletion not run yet. The api's default list. */
const OPEN: readonly string[] = ['queued', 'processing', 'scheduled'];

/**
 * A-05 (PRD §13.5): export and deletion requests, oldest due first, with a timer against each
 * limit (export 72 hours, deletion 30 days). Open requests by default; Status reaches finished
 * ones. Retry, notes and support-recorded withdrawals wait for their routes (CC-1 B).
 */
export function PrivacyQueue({
  kind,
  status,
}: {
  kind: Kind | undefined;
  status: PrivacyStatus | undefined;
}) {
  const id = useId();
  const navigate = useNavigate();
  const list = useInfiniteQuery({
    queryKey: ['privacy-requests', kind ?? 'all', status ?? 'open'],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/admin/privacy/requests', {
          params: {
            query: {
              limit: 25,
              ...(kind ? { kind } : {}),
              ...(status ? { status } : {}),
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
              search: { kind: (e.target.value || undefined) as Kind | undefined, status },
            })
          }
        >
          <option value="">All requests</option>
          <option value="export">{PRIVACY_KIND_LABEL.export}</option>
          <option value="delete">{PRIVACY_KIND_LABEL.delete}</option>
        </select>
        <label htmlFor={`${id}-status`}>Status</label>
        <select
          id={`${id}-status`}
          value={status ?? ''}
          onChange={(e) =>
            void navigate({
              to: '/privacy-requests',
              search: { kind, status: (e.target.value || undefined) as PrivacyStatus | undefined },
            })
          }
        >
          <option value="">Open</option>
          {PRIVACY_STATUSES.map((s) => (
            <option key={s} value={s}>
              {PRIVACY_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </div>
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <ErrorView error={list.error} onRetry={() => void list.refetch()} />
      ) : items.length === 0 ? (
        <Empty>{status ? 'No requests with this status.' : 'No requests waiting.'}</Empty>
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
                const open = OPEN.includes(r.status);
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
