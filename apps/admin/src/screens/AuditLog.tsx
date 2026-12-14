import { useInfiniteQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { api, unwrap } from '../api/client';
import { LoadMore, nextCursor } from '../components/paging';
import { Empty, ErrorView, Loading, PageHeader } from '../components/ui';
import { formatDateTime } from '../format';
import { AUDIT_ACTION_LABEL } from './labels';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A-10 (PRD §13.10): staff and system actions, newest first, read-only. Filters by user and staff
 * member. Action and date filters and the CSV export wait for their routes (CC-1 E).
 */
export function AuditLog({
  targetUserId,
  actor,
}: {
  targetUserId: string | undefined;
  actor: string | undefined;
}) {
  const id = useId();
  const navigate = useNavigate();
  const [user, setUser] = useState(targetUserId ?? '');
  const [staff, setStaff] = useState(actor ?? '');
  const userInvalid = user.trim() !== '' && !UUID.test(user.trim());

  const list = useInfiniteQuery({
    queryKey: ['audit', targetUserId ?? '', actor ?? ''],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/admin/audit', {
          params: {
            query: {
              limit: 50,
              ...(targetUserId ? { targetUserId } : {}),
              ...(actor ? { actor } : {}),
              ...(pageParam ? { cursor: pageParam } : {}),
            },
          },
        }),
      ),
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      <PageHeader title="Audit log" />
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          if (userInvalid) return;
          void navigate({
            to: '/audit',
            search: {
              targetUserId: user.trim().toLowerCase() || undefined,
              actor: staff.trim() || undefined,
            },
          });
        }}
      >
        <label htmlFor={`${id}-user`}>User ID</label>
        <input
          id={`${id}-user`}
          value={user}
          aria-invalid={userInvalid}
          onChange={(e) => setUser(e.target.value)}
        />
        <label htmlFor={`${id}-actor`}>Staff ID</label>
        <input id={`${id}-actor`} value={staff} onChange={(e) => setStaff(e.target.value)} />
        <button type="submit">Filter</button>
        {userInvalid ? <p className="field-error">A user ID looks like 0193a1b2-…</p> : null}
      </form>
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <ErrorView error={list.error} onRetry={() => void list.refetch()} />
      ) : items.length === 0 ? (
        <Empty>No entries.</Empty>
      ) : (
        <>
          <table>
            <caption className="sr-only">Audit entries, newest first</caption>
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Who</th>
                <th scope="col">Action</th>
                <th scope="col">User</th>
                <th scope="col">Reason</th>
              </tr>
            </thead>
            <tbody>
              {items.map((e) => (
                <tr key={e.id}>
                  <td>{formatDateTime(e.at)}</td>
                  <td>
                    {e.actorType === 'system' ? 'System' : 'Staff'}{' '}
                    <span className="mono">{e.actor.slice(0, 8)}</span>
                  </td>
                  <td>{AUDIT_ACTION_LABEL[e.action] ?? e.action}</td>
                  <td>
                    {e.targetUserId ? (
                      <Link to="/users/$id" params={{ id: e.targetUserId }}>
                        {e.targetUserId.slice(0, 8)}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{e.reason ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <LoadMore query={list} />
        </>
      )}
    </>
  );
}
