import { useInfiniteQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useId, useRef, useState } from 'react';
import { api, ApiError, unwrap } from '../api/client';
import { IfRole } from '../auth';
import { LoadMore, nextCursor } from '../components/paging';
import { Empty, ErrorView, Loading, PageHeader, useKeepFocus } from '../components/ui';
import { formatDateTime } from '../format';
import { AUDIT_ACTION_LABEL, UNNAMED_ACTIONS } from './labels';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A calendar day in IST, as `<input type="date">` gives it. */
export const IST_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The A-10 filters kept in the URL: IDs, an action name and IST days, never personal data. */
export interface AuditSearch {
  targetUserId?: string;
  actor?: string;
  action?: string;
  from?: string;
  to?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const istStart = (day: string) => new Date(`${day}T00:00:00+05:30`);

/**
 * The contract's filters: `from` is the start of the first IST day; `to` (exclusive) is the start
 * of the day after the last, so both days chosen are included.
 */
function queryOf(search: AuditSearch) {
  const { targetUserId, actor, action, from, to } = search;
  return {
    ...(targetUserId ? { targetUserId } : {}),
    ...(actor ? { actor } : {}),
    ...(action ? { action } : {}),
    ...(from ? { from: istStart(from).toISOString() } : {}),
    ...(to ? { to: new Date(istStart(to).getTime() + DAY_MS).toISOString() } : {}),
  };
}

/** Downloads the filtered log as CSV (admin only; admin-api refuses anyone else). */
function ExportButton({ search }: { search: AuditSearch }) {
  const [state, setState] = useState<'idle' | 'busy' | 'failed' | 'signed-out'>('idle');
  const button = useKeepFocus(state === 'busy');
  return (
    <>
      <button
        ref={button}
        type="button"
        disabled={state === 'busy'}
        onClick={async () => {
          setState('busy');
          const result = await api
            .GET('/admin/audit/export', {
              params: { query: queryOf(search) },
              parseAs: 'blob',
            })
            .catch(() => null); // the server can't be reached
          const data = result?.data;
          if (!result?.response.ok || !data) {
            setState(result?.response.status === 401 ? 'signed-out' : 'failed');
            return;
          }
          const name =
            /filename="([^"]+)"/.exec(
              result.response.headers.get('content-disposition') ?? '',
            )?.[1] ?? 'paisaroll-audit.csv';
          const url = URL.createObjectURL(data);
          const a = document.createElement('a');
          a.href = url;
          a.download = name;
          a.click();
          URL.revokeObjectURL(url);
          setState('idle');
        }}
      >
        {state === 'busy' ? 'Exporting…' : 'Export CSV'}
      </button>
      {state === 'failed' ? (
        <p role="alert" className="field-error">
          The export didn&apos;t work. Please try again.
        </p>
      ) : state === 'signed-out' ? (
        <ErrorView error={new ApiError(401, 'unauthorized', '')} />
      ) : null}
    </>
  );
}

/**
 * A-10 (PRD §13.10): staff and system actions, newest first, read-only. Filters by user, staff
 * member, action and IST date; admins can export the filtered log as CSV (at most 10,000 rows).
 */
export function AuditLog({ search }: { search: AuditSearch }) {
  const id = useId();
  const navigate = useNavigate();
  const [user, setUser] = useState(search.targetUserId ?? '');
  const [staff, setStaff] = useState(search.actor ?? '');
  const [action, setAction] = useState(search.action ?? '');
  const [from, setFrom] = useState(search.from ?? '');
  const [to, setTo] = useState(search.to ?? '');
  const userInvalid = user.trim() !== '' && !UUID.test(user.trim());
  const rangeInvalid = from !== '' && to !== '' && to < from;
  const query = queryOf(search);
  const userField = useRef<HTMLInputElement>(null);
  const toField = useRef<HTMLInputElement>(null);

  const list = useInfiniteQuery({
    queryKey: ['audit', query],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/admin/audit', {
          params: { query: { limit: 50, ...query, ...(pageParam ? { cursor: pageParam } : {}) } },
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
          // The field in error takes focus, so its message is read out.
          if (userInvalid) return userField.current?.focus();
          if (rangeInvalid) return toField.current?.focus();
          void navigate({
            to: '/audit',
            search: {
              targetUserId: user.trim().toLowerCase() || undefined,
              actor: staff.trim() || undefined,
              action: action || undefined,
              from: from || undefined,
              to: to || undefined,
            },
          });
        }}
      >
        <label htmlFor={`${id}-user`}>User ID</label>
        <input
          ref={userField}
          id={`${id}-user`}
          value={user}
          aria-invalid={userInvalid}
          aria-describedby={userInvalid ? `${id}-user-error` : undefined}
          onChange={(e) => setUser(e.target.value)}
        />
        <label htmlFor={`${id}-actor`}>Staff ID</label>
        <input id={`${id}-actor`} value={staff} onChange={(e) => setStaff(e.target.value)} />
        <label htmlFor={`${id}-action`}>Action</label>
        <select id={`${id}-action`} value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">Any action</option>
          {Object.entries(AUDIT_ACTION_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
          {UNNAMED_ACTIONS.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
        <label htmlFor={`${id}-from`}>From (IST)</label>
        <input
          id={`${id}-from`}
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <label htmlFor={`${id}-to`}>To (IST)</label>
        <input
          ref={toField}
          id={`${id}-to`}
          type="date"
          value={to}
          aria-invalid={rangeInvalid}
          aria-describedby={rangeInvalid ? `${id}-to-error` : undefined}
          onChange={(e) => setTo(e.target.value)}
        />
        <button type="submit">Filter</button>
        <IfRole role="admin">
          <ExportButton search={search} />
        </IfRole>
        {userInvalid ? (
          <p id={`${id}-user-error`} className="field-error">
            A user ID looks like 0193a1b2-…
          </p>
        ) : null}
        {rangeInvalid ? (
          <p id={`${id}-to-error`} className="field-error">
            The end date is before the start date.
          </p>
        ) : null}
      </form>
      {list.isPending ? (
        <Loading />
      ) : list.isError && !list.isFetchNextPageError ? (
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
