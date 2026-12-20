import { getReferrals } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import type { LocalDate } from '@paisaroll/engine';
import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import {
  decideReferral,
  referralsForReview,
  referrerMonthCount,
} from '../../../src/modules/referrals';
import { expectContract, useHarness } from '../../support/harness';
import { istDay, newUser, setUpTracker, takeQuiz } from './helpers';

const h = useHarness();
const DAY = 86_400_000;
type User = Awaited<ReturnType<typeof newUser>>;

/** A friend who signs up with the inviter's code; the attestation passes unless told otherwise. */
async function friendOf(inviter: User, options: { attestation?: string; deviceId?: string } = {}) {
  return newUser(h, { referralCode: inviter.code.toLowerCase(), attestation: 'pass', ...options });
}

/** The friend finishes tracker setup (architecture §4.5 step 4). */
async function finishSetup(friend: User) {
  await takeQuiz(friend);
  const res = await setUpTracker(friend);
  expect(res.status).toBe(200);
}

async function referralsOf(u: User) {
  const res = await u.as('GET', '/referrals');
  expectContract(res, getReferrals, 200);
  return res.body as {
    code: string;
    link: string;
    rewardCoins: number;
    rewardedThisMonth: number;
    counts: { joined: number; finishingSetup: number; rewarded: number; notEligible: number };
  };
}

async function referralRow(friend: User) {
  const [row] = await h.db
    .select()
    .from(schema.referrals)
    .where(eq(schema.referrals.friendId, friend.id));
  return row;
}

async function referralCoins(u: User) {
  const rows = await h.db
    .select()
    .from(schema.coinLedger)
    .where(and(eq(schema.coinLedger.userId, u.id), eq(schema.coinLedger.reason, 'referral')));
  return rows.reduce((s, r) => s + r.coins, 0);
}

async function hasSquadBuilder(u: User) {
  const rows = await h.db
    .select()
    .from(schema.userBadges)
    .where(and(eq(schema.userBadges.userId, u.id), eq(schema.userBadges.badge, 'squad_builder')));
  return rows.length === 1;
}

const today = () => istDay(h.clock.now()) as LocalDate;

describe('referrals (PRD §9.8; master plan §2.3; engine-spec §12.5)', () => {
  it('RF-1: a new phone and device that pass attestation pay the inviter 100 coins at setup', async () => {
    const inviter = await newUser(h);
    const friend = await friendOf(inviter);

    expect(await referralsOf(inviter)).toEqual({
      code: inviter.code,
      link: `https://paisaroll.com/r/${inviter.code}`,
      rewardCoins: 100,
      rewardedThisMonth: 0,
      counts: { joined: 1, finishingSetup: 1, rewarded: 0, notEligible: 0 },
    });
    expect(await referralRow(friend)).toBeUndefined();

    await finishSetup(friend);
    const row = await referralRow(friend);
    expect(row).toMatchObject({ referrerId: inviter.id, status: 'rewarded', flags: [] });
    expect(row!.coinEntryId).not.toBeNull();
    expect(await referralCoins(inviter)).toBe(100);
    expect(await referralCoins(friend)).toBe(0); // the friend gets nothing in V1
    expect((await referralsOf(inviter)).counts).toEqual({
      joined: 1,
      finishingSetup: 0,
      rewarded: 1,
      notEligible: 0,
    });
    expect((await referralsOf(inviter)).rewardedThisMonth).toBe(1);
  });

  it('shows each user only their own invites (IDOR)', async () => {
    const inviter = await newUser(h);
    const friend = await friendOf(inviter);
    await finishSetup(friend);
    const other = await newUser(h);
    const mine = await referralsOf(other);
    expect(mine.code).toBe(other.code);
    expect(mine.counts).toEqual({ joined: 0, finishingSetup: 0, rewarded: 0, notEligible: 0 });
    expect((await referralsOf(friend)).counts.joined).toBe(0);
  });

  it('does nothing for a user who signed up without a code', async () => {
    const u = await newUser(h);
    await finishSetup(u);
    expect(await referralRow(u)).toBeUndefined();
  });

  it('RF-2: a device another account signed in on is not eligible at once', async () => {
    const inviter = await newUser(h);
    const shared = await newUser(h, { attestation: 'pass' });
    const friend = await friendOf(inviter, { deviceId: shared.deviceId });
    await finishSetup(friend);
    expect(await referralRow(friend)).toMatchObject({
      status: 'not_eligible',
      flags: ['repeat_device'],
      coinEntryId: null,
    });
    expect(await referralCoins(inviter)).toBe(0);
    expect((await referralsOf(inviter)).counts).toMatchObject({ notEligible: 1, rewarded: 0 });
  });

  it("the inviter's own device counts as seen", async () => {
    const inviter = await newUser(h);
    const friend = await friendOf(inviter, { deviceId: inviter.deviceId });
    await finishSetup(friend);
    expect(await referralRow(friend)).toMatchObject({
      status: 'not_eligible',
      flags: ['repeat_device'],
    });
  });

  it('a number or install from an account erased in the last 12 months is not eligible', async () => {
    const inviter = await newUser(h);
    const byPhone = await friendOf(inviter);
    const byInstall = await friendOf(inviter);
    const expiresAt = new Date(h.clock.now().getTime() + 300 * DAY);
    await h.db.insert(schema.fraudMarkers).values([
      { kind: 'phone', markerHmac: h.deps.phoneHash(byPhone.phone), expiresAt },
      { kind: 'install', markerHmac: h.deps.markerHash(byInstall.deviceId), expiresAt },
    ]);
    await finishSetup(byPhone);
    await finishSetup(byInstall);
    expect(await referralRow(byPhone)).toMatchObject({
      status: 'not_eligible',
      flags: ['repeat_phone'],
    });
    expect(await referralRow(byInstall)).toMatchObject({
      status: 'not_eligible',
      flags: ['repeat_device'],
    });
    expect(await referralCoins(inviter)).toBe(0);
  });

  it('an expired fraud marker no longer counts', async () => {
    const inviter = await newUser(h);
    const friend = await friendOf(inviter);
    await h.db.insert(schema.fraudMarkers).values({
      kind: 'phone',
      markerHmac: h.deps.phoneHash(friend.phone),
      expiresAt: new Date(h.clock.now().getTime() - 1),
    });
    await finishSetup(friend);
    expect(await referralRow(friend)).toMatchObject({ status: 'rewarded' });
  });

  it('a failed or missing attestation is held for review, shown as finishing setup', async () => {
    const inviter = await newUser(h);
    const failed = await friendOf(inviter, { attestation: 'fail' });
    const missing = await friendOf(inviter, { attestation: 'none' });
    await finishSetup(failed);
    await finishSetup(missing);
    for (const f of [failed, missing]) {
      expect(await referralRow(f)).toMatchObject({
        status: 'pending_review',
        flags: ['attestation_failed'],
        coinEntryId: null,
      });
    }
    expect(await referralCoins(inviter)).toBe(0);
    expect((await referralsOf(inviter)).counts).toEqual({
      joined: 2,
      finishingSetup: 2,
      rewarded: 0,
      notEligible: 0,
    });
  });

  it('a seen device with a failed attestation is final, not held', async () => {
    const inviter = await newUser(h);
    const friend = await friendOf(inviter, { deviceId: inviter.deviceId, attestation: 'fail' });
    await finishSetup(friend);
    expect(await referralRow(friend)).toMatchObject({
      status: 'not_eligible',
      flags: ['repeat_device', 'attestation_failed'],
    });
  });

  it('A-07: approve pays the inviter, reject pays nothing, and a decided referral is 409', async () => {
    const inviter = await newUser(h);
    const a = await friendOf(inviter, { attestation: 'fail' });
    const b = await friendOf(inviter, { attestation: 'fail' });
    await finishSetup(a);
    h.clock.advance(1_000);
    await finishSetup(b);

    const held = await referralsForReview(h.db, { limit: 10 });
    const mine = held.filter((r) => r.referrerId === inviter.id);
    expect(mine.map((r) => r.friendId)).toEqual([a.id, b.id]);
    expect(mine[0]).toMatchObject({ status: 'pending_review', flags: ['attestation_failed'] });
    const rowA = mine[0]!;
    const afterA = await referralsForReview(h.db, {
      limit: 10,
      after: { createdKey: rowA.createdKey, id: rowA.id },
    });
    expect(afterA.some((r) => r.id === rowA.id)).toBe(false);
    expect(afterA.some((r) => r.friendId === b.id)).toBe(true);

    const decide = (id: string, decision: 'approve' | 'reject') =>
      h.db.transaction((tx) =>
        decideReferral(
          tx,
          h.deps,
          { referralId: id, decision, reason: 'checked the signals', staff: 'staff@test' },
          today(),
        ),
      );
    const approved = await decide(rowA.id, 'approve');
    expect(approved).toMatchObject({
      id: rowA.id,
      status: 'rewarded',
      flags: ['attestation_failed'],
    });
    expect(await referralCoins(inviter)).toBe(100);
    expect(await referralRow(a)).toMatchObject({
      reviewedBy: 'staff@test',
      reviewReason: 'checked the signals',
    });

    const rowB = mine[1]!;
    expect(await decide(rowB.id, 'reject')).toMatchObject({ status: 'rejected' });
    expect(await referralCoins(inviter)).toBe(100);

    await expect(decide(rowA.id, 'approve')).rejects.toMatchObject({
      status: 409,
      code: 'referral_not_pending',
    });
    await expect(decide(rowB.id, 'reject')).rejects.toMatchObject({ status: 409 });
    expect(await referralCoins(inviter)).toBe(100);
    await expect(decide('00000000-0000-4000-8000-000000000000', 'approve')).rejects.toMatchObject({
      status: 404,
    });

    expect((await referralsOf(inviter)).counts).toEqual({
      joined: 2,
      finishingSetup: 0,
      rewarded: 1,
      notEligible: 1,
    });
  });

  it('RF-3: past 5 rewards in a calendar month a friend pays nothing, now or later; Squad Builder at 3', async () => {
    const inviter = await newUser(h);
    const friends: User[] = [];
    for (let i = 0; i < 6; i++) {
      const f = await friendOf(inviter);
      await finishSetup(f);
      friends.push(f);
      if (i === 1) expect(await hasSquadBuilder(inviter)).toBe(false);
      if (i === 2) expect(await hasSquadBuilder(inviter)).toBe(true);
    }
    expect(await referralCoins(inviter)).toBe(500);
    expect(await referralRow(friends[5]!)).toMatchObject({
      status: 'not_eligible',
      flags: ['monthly_cap'],
      coinEntryId: null,
    });
    const now = await referralsOf(inviter);
    expect(now.rewardedThisMonth).toBe(5);
    expect(now.counts).toEqual({ joined: 6, finishingSetup: 0, rewarded: 5, notEligible: 1 });

    // A held referral approved while the month is full is approved with nothing paid.
    const held = await friendOf(inviter, { attestation: 'fail' });
    await finishSetup(held);
    const row = await referralRow(held);
    const decided = await h.db.transaction((tx) =>
      decideReferral(
        tx,
        h.deps,
        { referralId: row!.id, decision: 'approve', reason: 'fine', staff: 'staff@test' },
        today(),
      ),
    );
    expect(decided).toMatchObject({
      status: 'approved',
      flags: ['attestation_failed', 'monthly_cap'],
    });
    expect(await referralCoins(inviter)).toBe(500);

    // Next calendar month there is room again; the 6th friend is never paid.
    h.clock.advance(30 * DAY);
    await inviter.renew();
    const next = await friendOf(inviter);
    await finishSetup(next);
    expect(await referralRow(next)).toMatchObject({ status: 'rewarded' });
    expect(await referralCoins(inviter)).toBe(600);
    expect(await referralRow(friends[5]!)).toMatchObject({ status: 'not_eligible' });
    expect((await referralsOf(inviter)).rewardedThisMonth).toBe(1);
  });

  it("A-07 monthly count: referrerMonthCount is the inviter's rewards this calendar month, as the member sees it", async () => {
    const inviter = await newUser(h);
    const other = await newUser(h);
    expect(await referrerMonthCount(h.db, inviter.id, today())).toBe(0);
    for (let i = 0; i < 2; i++) await finishSetup(await friendOf(inviter));
    await finishSetup(await friendOf(other));

    expect(await referrerMonthCount(h.db, inviter.id, today())).toBe(2);
    expect((await referralsOf(inviter)).rewardedThisMonth).toBe(2);
    expect(await referrerMonthCount(h.db, other.id, today())).toBe(1);

    h.clock.advance(30 * DAY);
    expect(await referrerMonthCount(h.db, inviter.id, today())).toBe(0);
  });

  it('an erased inviter gets no referral', async () => {
    const inviter = await newUser(h);
    const friend = await friendOf(inviter);
    await h.db
      .update(schema.users)
      .set({ status: 'deleted' })
      .where(eq(schema.users.id, inviter.id));
    await finishSetup(friend);
    expect(await referralRow(friend)).toBeUndefined();
  });
});
