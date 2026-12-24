import {
  decideReferral as decideHeldReferral,
  referralsForReview,
  referrerMonthCount,
  type ReviewItem,
} from '../modules/referrals';
import { istToday } from '../modules/tracker';
import { writeAudit } from './audit';
import type { AdminDeps } from './deps';
import { adminErrors } from './http';
import { decodeCursor, pageOf, PG_TIMESTAMP, UUID } from './paging';
import { hasRole } from './roles';
import type { StaffAction } from './users';

const toItem = (item: ReviewItem, monthCount: number) => ({
  id: item.id,
  referrerId: item.referrerId,
  friendId: item.friendId,
  status: item.status,
  flags: item.flags,
  referrerMonthCount: monthCount,
  createdAt: item.createdAt,
});

/**
 * A-07 (PRD §13.7): referrals held for review, oldest first, through WS6's referral module. The
 * monthly count is the referrer's rewards this month, so staff can see the cap before approving.
 */
export async function listReferralReviews(
  deps: AdminDeps,
  query: { limit: number; cursor?: string },
) {
  const after = query.cursor ? decodeCursor(query.cursor, [PG_TIMESTAMP, UUID]) : null;
  const rows = await referralsForReview(deps.db, {
    limit: query.limit + 1,
    ...(after ? { after: { createdKey: after[0]!, id: after[1]! } } : {}),
  });
  const today = istToday(deps.clock);
  const counts = new Map<string, number>();
  for (const { referrerId } of rows.slice(0, query.limit)) {
    if (!counts.has(referrerId)) {
      counts.set(referrerId, await referrerMonthCount(deps.db, referrerId, today));
    }
  }
  return pageOf(
    rows,
    query.limit,
    (r) => toItem(r, counts.get(r.referrerId) ?? 0),
    (r) => [r.createdKey, r.id],
  );
}

/**
 * A-07: approve or reject a held referral through WS6's `decideReferral`, which pays 100 coins on
 * approval if the referrer's month has room. Support may only reject. The decision and its audit row commit together.
 */
export async function decideReferral(
  deps: AdminDeps,
  referralId: string,
  decision: 'approve' | 'reject',
  action: StaffAction,
) {
  return deps.db.transaction(async (tx) => {
    const today = istToday(deps.clock);
    // A referral no longer held is WS6's 409 `referral_not_pending`.
    const item = await decideHeldReferral(
      tx,
      deps,
      { referralId, decision, reason: action.reason, staff: `staff:${action.staff.id}` },
      today,
    );
    // Only an admin may approve (decision J5; engine-spec §12.5). Refusing here undoes the payout,
    // and keeps 404 and 409 the same for every role.
    if (decision === 'approve' && !hasRole(action.staff, 'admin')) throw adminErrors.forbidden();
    await writeAudit(tx, {
      ...action,
      action: 'referral.decide',
      at: deps.clock.now(),
      targetUserId: item.referrerId,
      details: { referralId: item.id, friendId: item.friendId, decision, status: item.status },
    });
    return toItem(item, await referrerMonthCount(tx, item.referrerId, today));
  });
}
