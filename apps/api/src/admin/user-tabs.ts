import { errors } from '../core/errors';
import { ledgerRows, type LedgerRow } from '../modules/coins';
import { referralRowsOf } from '../modules/referrals';
import type { AdminDeps } from './deps';
import { decodeCursor, pageOf, UUID } from './paging';
import { findUser } from './users';

type Detail =
  'goal_deleted' | 'goal_target_lowered' | 'referral_rejected' | 'support' | 'no_spend_cleared';

const toCoinEntry = (r: LedgerRow) => ({
  id: r.id,
  type: r.type,
  reason: r.reason,
  coins: r.coins,
  on: r.on,
  expiresOn: r.expiresOn,
  detail: r.detail as Detail | null,
  actor: r.actor,
  createdAt: r.createdAt.toISOString(),
});

/**
 * A-02 coins tab: the user's ledger newest first, through WS6's `ledgerRows`. One member's ledger
 * is small (a few entries a day at most), so it is paged in memory; the cursor is the last id shown.
 */
export async function listUserCoins(
  deps: AdminDeps,
  userId: string,
  query: { limit: number; cursor?: string },
) {
  await findUser(deps.db, userId);
  const rows = (await ledgerRows(deps.db, userId)).reverse();
  let start = 0;
  if (query.cursor) {
    const [after] = decodeCursor(query.cursor, [UUID]);
    const i = rows.findIndex((r) => r.id === after);
    if (i < 0) throw errors.invalidRequest();
    start = i + 1;
  }
  return pageOf(rows.slice(start, start + query.limit + 1), query.limit, toCoinEntry, (r) => [
    r.id,
  ]);
}

/** A-02 referrals tab, through WS6's referral module: statuses and flags, never the other person. */
export async function listUserReferrals(deps: AdminDeps, userId: string) {
  await findUser(deps.db, userId);
  return { items: await referralRowsOf(deps.db, userId) };
}
