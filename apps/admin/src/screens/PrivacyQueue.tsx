import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { api, unwrap, type Schemas } from '../api/client';
import { can, useMe } from '../auth';
import { LoadMore, nextCursor } from '../components/paging';
import {
  Dialog,
  Empty,
  ErrorView,
  Loading,
  PageHeader,
  ReasonField,
  reasonText,
  useCatchFocus,
  useKeepFocus,
  type ReasonValue,
} from '../components/ui';
import { formatDateTime, timeLeft } from '../format';
import { PRIVACY_KIND_LABEL, PRIVACY_STATUS_LABEL } from './labels';

type Request = Schemas['AdminPrivacyRequest'];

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

/** What admin-api accepts a retry for (conflict log 88): an overdue export that isn't ready yet. */
const canRetry = (r: Request, now: Date) =>
  r.kind === 'export' &&
  (r.status === 'queued' || r.status === 'processing') &&
  timeLeft(r.dueBy, now).overdue;

/**
 * A-05 (PRD §13.5): export and deletion requests, oldest due first, with a timer against each
 * limit (export 72 hours, deletion 30 days). Open requests by default; Status reaches finished
 * ones. Support and admin keep notes on a request and can queue an overdue export again;
 * support-recorded withdrawals are on the user's Consents tab.
 */
export function PrivacyQueue({
  kind,
  status,
}: {
  kind: Kind | undefined;
  status: PrivacyStatus | undefined;
}) {
  const id = useId();
  const me = useMe();
  const canAct = can(me.role, 'support');
  const [noting, setNoting] = useState<Request | null>(null);
  const [retrying, setRetrying] = useState<Request | null>(null);
  const [notice, setNotice] = useState('');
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
  const done = useCatchFocus<HTMLParagraphElement>(notice, list.dataUpdatedAt);
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      <PageHeader title="Privacy requests">
        <p className="muted">
          Exports are due within 72 hours. Deletions run 30 days after the request.
        </p>
      </PageHeader>
      <p className="sr-only" role="status" aria-live="polite">
        {notice}
      </p>
      {notice ? (
        <p ref={done} tabIndex={-1} className="notice">
          {notice}
        </p>
      ) : null}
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
      ) : list.isError && !list.isFetchNextPageError ? (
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
                {canAct ? <th scope="col">Notes</th> : null}
                {canAct ? <th scope="col">Retry</th> : null}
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
                    {canAct ? (
                      <td>
                        <button
                          type="button"
                          aria-label={`Notes on ${PRIVACY_KIND_LABEL[r.kind]} ${r.id.slice(0, 8)}`}
                          onClick={() => setNoting(r)}
                        >
                          Notes
                        </button>
                      </td>
                    ) : null}
                    {canAct ? (
                      <td>
                        {canRetry(r, now) ? (
                          <button
                            type="button"
                            aria-label={`Retry ${PRIVACY_KIND_LABEL[r.kind]} ${r.id.slice(0, 8)}`}
                            onClick={() => {
                              setNotice('');
                              setRetrying(r);
                            }}
                          >
                            Retry
                          </button>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <LoadMore query={list} />
        </>
      )}
      <Dialog
        open={noting !== null}
        title={noting ? `Notes: ${PRIVACY_KIND_LABEL[noting.kind]}` : ''}
        onClose={() => setNoting(null)}
      >
        {noting ? <Notes request={noting} onClose={() => setNoting(null)} /> : null}
      </Dialog>
      <Dialog open={retrying !== null} title="Retry data export" onClose={() => setRetrying(null)}>
        {retrying ? (
          <RetryForm
            request={retrying}
            onClose={() => setRetrying(null)}
            onDone={() => setNotice('Export queued again.')}
          />
        ) : null}
      </Dialog>
    </>
  );
}

/** Queues an overdue export again, with a reason for the audit log. */
function RetryForm({
  request,
  onClose,
  onDone,
}: {
  request: Request;
  onClose: () => void;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState<ReasonValue>({ kind: 'Privacy request', note: '' });
  const text = reasonText(reason);
  const retry = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/admin/privacy/requests/{id}/retry', {
          params: { path: { id: request.id } },
          body: { reason: text! },
        }),
      ),
    onSuccess: () => {
      onDone();
      onClose();
    },
    // After a refusal too: the row behind the dialog is then out of date.
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['privacy-requests'] }),
  });
  const submit = useKeepFocus(retry.isPending);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text && !retry.isPending) retry.mutate();
      }}
    >
      <p>The export goes back in the queue for the next hourly run. Its due time stays the same.</p>
      <ReasonField
        value={reason}
        onChange={setReason}
        kinds={['Privacy request', 'Support request', 'Other']}
      />
      {retry.isError ? <ErrorView error={retry.error} /> : null}
      <div className="dialog-actions">
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button ref={submit} type="submit" className="primary" disabled={!text || retry.isPending}>
          {retry.isPending ? 'Working…' : 'Queue again'}
        </button>
      </div>
    </form>
  );
}

/** Notes on one request, oldest first, and a field to add one. Each note is kept in the audit log. */
function Notes({ request, onClose }: { request: Request; onClose: () => void }) {
  const id = useId();
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const key = ['privacy-notes', request.id];
  // A new note goes last, so ask for the largest page the api gives: it is then in view.
  const notes = useInfiniteQuery({
    queryKey: key,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/admin/privacy/requests/{id}/notes', {
          params: {
            path: { id: request.id },
            query: { limit: 100, ...(pageParam ? { cursor: pageParam } : {}) },
          },
        }),
      ),
  });
  const items = notes.data?.pages.flatMap((p) => p.items) ?? [];
  const add = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/admin/privacy/requests/{id}/notes', {
          params: { path: { id: request.id } },
          body: { note: note.trim() },
        }),
      ),
    onSuccess: () => {
      setNote('');
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
  const submit = useKeepFocus(add.isPending);
  return (
    <>
      {notes.isPending ? (
        <Loading />
      ) : notes.isError && !notes.isFetchNextPageError ? (
        <ErrorView error={notes.error} onRetry={() => void notes.refetch()} />
      ) : items.length === 0 ? (
        <Empty>No notes yet.</Empty>
      ) : (
        <>
          <ol className="notes">
            {items.map((n) => (
              <li key={n.id}>
                <p className="muted">{formatDateTime(n.at)}</p>
                <p>{n.note}</p>
              </li>
            ))}
          </ol>
          <LoadMore query={notes} />
        </>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (note.trim()) add.mutate();
        }}
      >
        <label htmlFor={`${id}-note`}>Add a note</label>
        <textarea
          id={`${id}-note`}
          rows={3}
          maxLength={1000}
          value={note}
          aria-describedby={`${id}-hint`}
          onChange={(e) => setNote(e.target.value)}
        />
        <p id={`${id}-hint`} className="hint">
          Don&apos;t type phone numbers, names or other personal details: notes are kept in the
          audit log.
        </p>
        {add.isError ? <ErrorView error={add.error} /> : null}
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            Close
          </button>
          <button
            ref={submit}
            type="submit"
            className="primary"
            disabled={!note.trim() || add.isPending}
          >
            {add.isPending ? 'Adding…' : 'Add note'}
          </button>
        </div>
      </form>
    </>
  );
}
