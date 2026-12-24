import type { Referrals as ReferralsSchema } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import {
  COIN_RULES,
  referralCheck,
  SQUAD_BUILDER_FRIENDS,
  type LocalDate,
  type ReferralFailure,
} from '@paisaroll/engine';
import { and, count, desc, eq, gte, inArray, ne, or, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { DbOrTx, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import { grantBadge } from '../badges';
import { award } from '../coins';
import { scheduleNotification } from '../notifications';
import { hasFraudMarker } from '../privacy';
import { referralErrors } from './errors';

const { referrals, users, devices, coinLedger } = schema;
type ReferralsBody = z.infer<typeof ReferralsSchema>;
type Status = (typeof schema.referralStatus.enumValues)[number];
export type ReferralFlag =
  'repeat_device' | 'repeat_phone' | 'attestation_failed' | 'monthly_cap' | 'setup_incomplete';

/** The invite link (PRD §9.8; plan D17; W-02). */
export const INVITE_LINK_BASE = 'https://paisaroll.com/r/';

const FLAG_OF: Record<ReferralFailure, ReferralFlag> = {
  phone_seen: 'repeat_phone',
  device_seen: 'repeat_device',
  integrity_failed: 'attestation_failed',
  setup_unfinished: 'setup_incomplete',
};

/** A failed check that is certain is final at once (owner, 2026-12-14); the rest go to review. */
const CERTAIN: readonly ReferralFailure[] = ['phone_seen', 'device_seen'];

/**
 * The friend's facts for the engine's `referralCheck` (engine-spec §12.5). The phone is new unless
 * it belonged to an account erased in the last 12 months (`phone_hmac` is unique among live
 * accounts). The device is new unless another account, or an erased one, has signed in on any install
 * the friend has used: signing up on the inviter's phone and then moving to another doesn't make it
 * new. Attestation is the active device's stored verdict; a missing one is not a pass.
 */
async function friendFacts(tx: Tx, deps: Pick<AppDeps, 'markerHash'>, friendId: string, now: Date) {
  const [friend] = await tx
    .select({ phoneHmac: users.phoneHmac })
    .from(users)
    .where(eq(users.id, friendId));
  const own = await tx
    .select({
      installId: devices.installId,
      attestation: devices.attestation,
      active: devices.active,
    })
    .from(devices)
    .where(eq(devices.userId, friendId));
  const installIds = own.map((d) => d.installId);
  // An empty marker never equals a 32-byte HMAC, so each call tests one kind only.
  const none = Buffer.alloc(0);
  const phoneSeen = await hasFraudMarker(
    tx,
    { phoneHmac: friend!.phoneHmac, installMarker: none },
    now,
  );
  const [other] = await tx
    .select({ id: devices.id })
    .from(devices)
    .where(and(inArray(devices.installId, installIds), ne(devices.userId, friendId)))
    .limit(1);
  let deviceSeen = !own.some((d) => d.active) || other !== undefined;
  for (const installId of installIds) {
    if (deviceSeen) break;
    deviceSeen = await hasFraudMarker(
      tx,
      { phoneHmac: none, installMarker: deps.markerHash(installId) },
      now,
    );
  }
  return {
    phoneNew: !phoneSeen,
    deviceNew: !deviceSeen,
    integrityPassed: own.find((d) => d.active)?.attestation === 'passed',
    setupFinished: true,
  };
}

/**
 * Pays the inviter for a qualified friend (100 coins; engine `earn` keeps it to 5 a calendar
 * month), plans N19 when paid, and grants Squad Builder at 3 qualified friends. Over the month's 5, the friend still
 * qualified but nothing is paid, now or later (engine RF-3; owner, 2026-12-14).
 */
async function payInviter(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  referral: { id: string; referrerId: string },
  today: LocalDate,
): Promise<{ coinEntryId: string | null }> {
  const res = await award(tx, deps, referral.referrerId, {
    reason: 'referral',
    on: today,
    ref: referral.id,
    awardKey: `referral:${referral.id}`,
  });
  // N19 (notifications §2.7) only when coins were paid; the dispatcher holds it over quiet hours.
  if (res.id) {
    const now = deps.clock.now();
    await scheduleNotification(tx, {
      userId: referral.referrerId,
      kind: 'N19',
      dedupeKey: `N19:${referral.id}`,
      scheduledFor: now,
      at: now,
    });
  }
  return { coinEntryId: res.id };
}

/**
 * Friends who passed every check (engine-spec §12.6 Squad Builder): rewarded, approved in review,
 * or qualified after the month's 5 rewards.
 */
const qualified = or(
  inArray(referrals.status, ['rewarded', 'approved']),
  and(eq(referrals.status, 'not_eligible'), sql`${referrals.flags} = '{monthly_cap}'::text[]`),
);

async function grantSquadBuilder(tx: Tx, deps: Pick<AppDeps, 'clock'>, referrerId: string) {
  const [row] = await tx
    .select({ n: count() })
    .from(referrals)
    .where(and(eq(referrals.referrerId, referrerId), qualified));
  if ((row?.n ?? 0) >= SQUAD_BUILDER_FRIENDS) {
    await grantBadge(tx, deps, referrerId, 'squad_builder');
  }
}

/**
 * Runs at the friend's tracker setup, inside its transaction and user lock (architecture §4.5 step
 * 4). A friend who signed up with a code gets one referral row, decided at once:
 * - every check passes: the inviter is paid (`rewarded`), or over the month's 5, `not_eligible`
 *   with `monthly_cap`;
 * - the phone or device was seen before: `not_eligible` with its flags;
 * - otherwise (attestation failed or missing): `pending_review` for A-07.
 * An inviter whose account is erased gets nothing, and one waiting for deletion is not paid: coins
 * stop on the day of the request (retention.md §7.2 step 5), so the row is `not_eligible` with no
 * flag. Runs once: setup happens once per user.
 */
export async function qualifyReferral(
  tx: Tx,
  deps: Pick<AppDeps, 'clock' | 'markerHash'>,
  friendId: string,
  today: LocalDate,
) {
  const [friend] = await tx
    .select({ referredBy: users.referredBy })
    .from(users)
    .where(eq(users.id, friendId));
  const referrerId = friend?.referredBy;
  if (!referrerId) return;
  const [referrer] = await tx
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, referrerId));
  if (!referrer || referrer.status === 'deleted') return;
  const [existing] = await tx
    .select({ id: referrals.id })
    .from(referrals)
    .where(eq(referrals.friendId, friendId));
  if (existing) return;

  const now = deps.clock.now();
  const check = referralCheck(await friendFacts(tx, deps, friendId, now));
  const flags = check.failed.map((f) => FLAG_OF[f]);
  const id = randomUUID();
  let status: Status;
  let coinEntryId: string | null = null;
  if (check.eligible && referrer.status !== 'active') {
    status = 'not_eligible';
  } else if (check.eligible) {
    coinEntryId = (await payInviter(tx, deps, { id, referrerId }, today)).coinEntryId;
    status = coinEntryId ? 'rewarded' : 'not_eligible';
    if (!coinEntryId) flags.push('monthly_cap');
  } else {
    status = check.failed.some((f) => CERTAIN.includes(f)) ? 'not_eligible' : 'pending_review';
  }
  await tx.insert(referrals).values({
    id,
    referrerId,
    friendId,
    // PROPOSED: the sign-up contract doesn't say how the code arrived (WS6 contract request).
    attribution: 'typed',
    status,
    flags,
    coinEntryId,
    createdAt: now,
    updatedAt: now,
  });
  if (check.eligible && referrer.status === 'active') await grantSquadBuilder(tx, deps, referrerId);
}

/**
 * Referral rewards paid to each of these referrers in `today`'s calendar month, those with none left
 * out: the member's "rewarded this month" and WS10's A-07 monthly count signal (PRD §13.7).
 */
export async function referrerMonthCounts(
  db: DbOrTx,
  userIds: readonly string[],
  today: LocalDate,
): Promise<Map<string, number>> {
  if (userIds.length === 0) return new Map();
  const rows = await db
    .select({ userId: coinLedger.userId, n: count() })
    .from(coinLedger)
    .where(
      and(
        inArray(coinLedger.userId, [...new Set(userIds)]),
        eq(coinLedger.type, 'earn'),
        eq(coinLedger.reason, 'referral'),
        gte(coinLedger.on, `${today.slice(0, 7)}-01`),
      ),
    )
    .groupBy(coinLedger.userId);
  return new Map(rows.map((r) => [r.userId, r.n]));
}

/** The same for one referrer. */
export async function referrerMonthCount(db: DbOrTx, userId: string, today: LocalDate) {
  return (await referrerMonthCounts(db, [userId], today)).get(userId) ?? 0;
}

/**
 * GET /referrals (PRD §9.8; owner, 2026-12-14). Counts only, never who. Joined is everyone who
 * signed up with the code; Finishing setup is those without a tracker yet or held in review;
 * Rewarded; Not eligible covers failed checks, rejections and friends past the month's 5.
 */
export async function referralsOf(
  db: DbOrTx,
  userId: string,
  today: LocalDate,
): Promise<ReferralsBody> {
  const [me] = await db
    .select({ code: users.referralCode })
    .from(users)
    .where(eq(users.id, userId));
  const rows = await db
    .select({ friendId: referrals.friendId, status: referrals.status })
    .from(referrals)
    .where(eq(referrals.referrerId, userId));
  const decided = new Set(rows.map((r) => r.friendId));
  const signedUp = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.referredBy, userId), ne(users.status, 'deleted')));
  const notSetUp = signedUp.filter((u) => !decided.has(u.id)).length;
  const by = (...s: Status[]) => rows.filter((r) => s.includes(r.status)).length;
  return {
    code: me!.code,
    link: `${INVITE_LINK_BASE}${me!.code}`,
    rewardCoins: COIN_RULES.referral.coins,
    rewardedThisMonth: await referrerMonthCount(db, userId, today),
    counts: {
      joined: rows.length + notSetUp,
      finishingSetup: notSetUp + by('pending_review'),
      rewarded: by('rewarded'),
      notEligible: by('not_eligible', 'rejected', 'approved'),
    },
  };
}

export interface ReviewItem {
  id: string;
  referrerId: string;
  friendId: string;
  status: 'pending_review' | 'approved' | 'rejected' | 'rewarded';
  flags: ReferralFlag[];
  createdAt: string;
}

const reviewColumns = {
  id: referrals.id,
  referrerId: referrals.referrerId,
  friendId: referrals.friendId,
  status: referrals.status,
  flags: referrals.flags,
  createdAt: referrals.createdAt,
  /** `timestamptz::text`, for a keyset cursor that keeps microseconds. */
  createdKey: sql<string>`${referrals.createdAt}::text`,
};
interface ReviewRow {
  id: string;
  referrerId: string;
  friendId: string;
  status: Status;
  flags: string[];
  createdAt: Date;
  createdKey: string;
}

function toReviewItem(r: ReviewRow): ReviewItem {
  return {
    id: r.id,
    referrerId: r.referrerId,
    friendId: r.friendId,
    status: r.status as ReviewItem['status'],
    flags: r.flags as ReferralFlag[],
    createdAt: r.createdAt.toISOString(),
  };
}

/**
 * For WS10's A-07 list: referrals held for review, oldest first. `after` is the last row's
 * `createdKey` and id; WS10 owns the cursor encoding. Returns up to `limit` rows.
 */
export async function referralsForReview(
  db: DbOrTx,
  query: { limit: number; after?: { createdKey: string; id: string } },
): Promise<(ReviewItem & { createdKey: string })[]> {
  const rows = (await db
    .select(reviewColumns)
    .from(referrals)
    .where(
      and(
        eq(referrals.status, 'pending_review'),
        query.after
          ? sql`(${referrals.createdAt}, ${referrals.id}) > (${query.after.createdKey}::timestamptz, ${query.after.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(referrals.createdAt, referrals.id)
    .limit(query.limit)) as ReviewRow[];
  return rows.map((r) => ({ ...toReviewItem(r), createdKey: r.createdKey }));
}

/**
 * For WS10's A-07 decision, inside WS10's transaction (with its audit row). Approve pays 100 coins
 * if the inviter's month has room (`rewarded`); with the month full it stays `approved` with
 * `monthly_cap` and nothing is paid. Reject needs WS10's reason. Only a held referral can be
 * decided: anything else is 409 `referral_not_pending`.
 */
export async function decideReferral(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  input: { referralId: string; decision: 'approve' | 'reject'; reason: string; staff: string },
  today: LocalDate,
): Promise<ReviewItem> {
  const [row] = await tx
    .select()
    .from(referrals)
    .where(eq(referrals.id, input.referralId))
    .for('update');
  if (!row) throw errors.notFound();
  if (row.status !== 'pending_review') throw referralErrors.notPending();

  const flags = [...row.flags];
  let status: Status = 'rejected';
  let coinEntryId: string | null = null;
  if (input.decision === 'approve') {
    const [referrer] = await tx
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, row.referrerId));
    // An inviter erased or waiting for deletion is approved with nothing paid; otherwise only a full
    // month pays nothing.
    if (referrer?.status === 'active') {
      coinEntryId = (await payInviter(tx, deps, row, today)).coinEntryId;
      if (!coinEntryId && !flags.includes('monthly_cap')) flags.push('monthly_cap');
    }
    status = coinEntryId ? 'rewarded' : 'approved';
  }
  const [updated] = await tx
    .update(referrals)
    .set({
      status,
      flags,
      coinEntryId,
      reviewedBy: input.staff,
      reviewReason: input.reason,
      updatedAt: deps.clock.now(),
    })
    .where(eq(referrals.id, row.id))
    .returning(reviewColumns);
  if (input.decision === 'approve') await grantSquadBuilder(tx, deps, row.referrerId);
  return toReviewItem(updated as ReviewRow);
}

/**
 * For WS10's A-02 referrals tab (admin contract `AdminUserReferral`): the user's referrals as
 * referrer and as friend, newest first. Status and flags only, never who the other person is.
 */
export async function referralRowsOf(db: DbOrTx, userId: string) {
  const rows = await db
    .select({
      id: referrals.id,
      referrerId: referrals.referrerId,
      status: referrals.status,
      flags: referrals.flags,
      createdAt: referrals.createdAt,
    })
    .from(referrals)
    .where(or(eq(referrals.referrerId, userId), eq(referrals.friendId, userId)))
    .orderBy(desc(referrals.createdAt), desc(referrals.id));
  return rows.map((r) => ({
    id: r.id,
    side: r.referrerId === userId ? ('referrer' as const) : ('friend' as const),
    status: r.status,
    flags: r.flags as ReferralFlag[],
    createdAt: r.createdAt.toISOString(),
  }));
}
