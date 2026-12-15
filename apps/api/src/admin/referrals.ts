import type { LocalDate } from '@paisaroll/engine';
import type { DbOrTx } from '../core/db';
import { AppError } from '../core/errors';
import {
  decideReferral as decideHeldReferral,
  referralsForReview,
  referralsOf,
  type ReviewItem,
} from '../modules/referrals';
import { istToday } from '../modules/tracker';
import { writeAudit } from './audit';
import type { AdminDeps } from './deps';
import { adminErrors } from './http';
import { decodeCursor, pageOf, PG_TIMESTAMP, UUID } from './paging';
import type { StaffAction } from './users';

/** Referral rewards paid to the referrer this calendar month: the number the member sees. */
async function monthCount(db: DbOrTx, referrerId: string, today: LocalDate) {
  return (await referralsOf(db, referrerId, today)).rewardedThisMonth;
}

const toItem = (item: ReviewItem, referrerMonthCount: number) => ({
  id: item.id,
  referrerId: item.referrerId,
  friendId: item.friendId,
  status: item.status,
  flags: item.flags,
  referrerMonthCount,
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
      counts.set(referrerId, await monthCount(deps.db, referrerId, today));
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
 * approval if the referrer's month has room. The decision and its audit row commit together.
 */
export async function decideReferral(
  deps: AdminDeps,
  referralId: string,
  decision: 'approve' | 'reject',
  action: StaffAction,
) {
  return deps.db.transaction(async (tx) => {
    const today = istToday(deps.clock);
    let item: ReviewItem;
    try {
      item = await decideHeldReferral(
        tx,
        deps,
        { referralId, decision, reason: action.reason, staff: `staff:${action.staff.id}` },
        today,
      );
    } catch (err) {
      // WS6 still answers its interim `version_conflict` for a referral no longer held; the
      // contract's code is `referral_not_pending` (WS-10 status, request R-6).
      if (err instanceof AppError && err.status === 409) throw adminErrors.referralNotPending();
      throw err;
    }
    await writeAudit(tx, {
      ...action,
      action: 'referral.decide',
      at: deps.clock.now(),
      targetUserId: item.referrerId,
      details: { referralId: item.id, friendId: item.friendId, decision, status: item.status },
    });
    return toItem(item, await monthCount(tx, item.referrerId, today));
  });
}
