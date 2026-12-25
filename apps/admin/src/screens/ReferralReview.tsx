import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { api, unwrap, type Schemas } from '../api/client';
import { can, IfRole, useMe } from '../auth';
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
import { formatCount, formatDateTime } from '../format';
import { REFERRAL_FLAG_LABEL, REFERRAL_STATUS_LABEL } from './labels';

type Item = Schemas['AdminReferralReviewItem'];

/**
 * A-07 (PRD §13.7): referrals held for fraud review, with their signals. Support can reject; only
 * an admin can approve (owner decision J5, engine-spec §12.5).
 */
export function ReferralReview() {
  const id = useId();
  const me = useMe();
  const [reviewing, setReviewing] = useState<Item | null>(null);
  const [notice, setNotice] = useState('');
  const list = useInfiniteQuery({
    queryKey: ['referral-reviews'],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/admin/referrals/review', {
          params: { query: { limit: 25, ...(pageParam ? { cursor: pageParam } : {}) } },
        }),
      ),
  });
  const done = useCatchFocus<HTMLParagraphElement>(notice, list.dataUpdatedAt);
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const canDecide = can(me.role, 'support');

  return (
    <>
      <PageHeader title="Referral review" />
      <p className="sr-only" role="status" aria-live="polite">
        {notice}
      </p>
      {notice ? (
        <p ref={done} tabIndex={-1} className="notice">
          {notice}
        </p>
      ) : null}
      {list.isPending ? (
        <Loading />
      ) : list.isError && !list.isFetchNextPageError ? (
        <ErrorView error={list.error} onRetry={() => void list.refetch()} />
      ) : items.length === 0 ? (
        <Empty>No referrals waiting for review.</Empty>
      ) : (
        <>
          <table>
            <caption className="sr-only">Referrals held for review</caption>
            <thead>
              <tr>
                <th scope="col" id={`${id}-referrer`}>
                  Referrer
                </th>
                <th scope="col" id={`${id}-friend`}>
                  Friend
                </th>
                <th scope="col">Signals</th>
                <th scope="col">Rewarded this month</th>
                <th scope="col">Status</th>
                <th scope="col">Joined</th>
                {canDecide ? <th scope="col">Decision</th> : null}
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id}>
                  <td id={`${r.id}-referrer`}>
                    <Link to="/users/$id" params={{ id: r.referrerId }}>
                      {r.referrerId.slice(0, 8)}
                    </Link>
                  </td>
                  <td id={`${r.id}-friend`}>
                    <Link to="/users/$id" params={{ id: r.friendId }}>
                      {r.friendId.slice(0, 8)}
                    </Link>
                  </td>
                  <td>
                    {r.flags.length === 0 ? (
                      'None'
                    ) : (
                      <ul className="chips">
                        {r.flags.map((f) => (
                          <li key={f} className="pill pill-warning">
                            {REFERRAL_FLAG_LABEL[f]}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td>{formatCount(r.referrerMonthCount)}</td>
                  <td>{REFERRAL_STATUS_LABEL[r.status]}</td>
                  <td>{formatDateTime(r.createdAt)}</td>
                  {canDecide ? (
                    <td>
                      {r.status === 'pending_review' ? (
                        <button
                          type="button"
                          aria-describedby={`${id}-referrer ${r.id}-referrer ${id}-friend ${r.id}-friend`}
                          onClick={() => setReviewing(r)}
                        >
                          Review
                        </button>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
          <LoadMore query={list} />
        </>
      )}
      <Dialog open={reviewing !== null} title="Review referral" onClose={() => setReviewing(null)}>
        {reviewing ? (
          <DecisionForm
            item={reviewing}
            onClose={() => setReviewing(null)}
            onDone={(decision) =>
              setNotice(decision === 'approve' ? 'Referral approved.' : 'Referral rejected.')
            }
          />
        ) : null}
      </Dialog>
    </>
  );
}

function DecisionForm({
  item,
  onClose,
  onDone,
}: {
  item: Item;
  onClose: () => void;
  onDone: (decision: 'approve' | 'reject') => void;
}) {
  const id = useId();
  const queryClient = useQueryClient();
  const [decision, setDecision] = useState<'approve' | 'reject'>('reject');
  const [reason, setReason] = useState<ReasonValue>({ kind: 'Fraud review', note: '' });
  const text = reasonText(reason);
  const decide = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/admin/referrals/{id}/decision', {
          params: { path: { id: item.id } },
          body: { decision, reason: text! },
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['referral-reviews'] });
      onDone(decision);
      onClose();
    },
  });
  const submit = useKeepFocus(decide.isPending);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text) decide.mutate();
      }}
    >
      <fieldset className="inline">
        <legend>Decision</legend>
        <IfRole role="admin">
          <label>
            <input
              type="radio"
              name={`${id}-d`}
              checked={decision === 'approve'}
              onChange={() => setDecision('approve')}
            />
            Approve
          </label>
        </IfRole>
        <label>
          <input
            type="radio"
            name={`${id}-d`}
            checked={decision === 'reject'}
            onChange={() => setDecision('reject')}
          />
          Reject
        </label>
      </fieldset>
      <p className="hint">
        {decision === 'approve'
          ? 'Approving credits 100 coins to the referrer if their monthly limit allows.'
          : 'Rejecting gives no coins. The reason is kept in the audit log.'}
      </p>
      <ReasonField
        value={reason}
        onChange={setReason}
        kinds={['Fraud review', 'Support request', 'Other']}
      />
      {decide.isError ? <ErrorView error={decide.error} /> : null}
      <div className="dialog-actions">
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button ref={submit} type="submit" className="primary" disabled={!text || decide.isPending}>
          {decide.isPending ? 'Working…' : decision === 'approve' ? 'Approve' : 'Reject'}
        </button>
      </div>
    </form>
  );
}
