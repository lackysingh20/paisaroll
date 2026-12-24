import { schema } from '@paisaroll/db';
import type { LocalDate } from '@paisaroll/engine';
import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { decideReferral, qualifyReferral } from '../../../src/modules/referrals';
import { useHarness } from '../../support/harness';
import { istDay, newUser, setUpTracker, takeQuiz } from './helpers';

/** The referral rules no other test proves (docs/qa/conformance/api-rule-map.md R3, R8, R9). */
const h = useHarness();
type User = Awaited<ReturnType<typeof newUser>>;
const today = () => istDay(h.clock.now()) as LocalDate;

const friendOf = (inviter: User, options: { attestation?: string; deviceId?: string } = {}) =>
  newUser(h, { referralCode: inviter.code, attestation: 'pass', ...options });

async function finishSetup(friend: User) {
  await takeQuiz(friend);
  expect((await setUpTracker(friend)).status).toBe(200);
}

async function referralRow(friend: User) {
  const [row] = await h.db
    .select()
    .from(schema.referrals)
    .where(eq(schema.referrals.friendId, friend.id));
  return row;
}

const rewards = (u: User) =>
  h.db
    .select()
    .from(schema.coinLedger)
    .where(and(eq(schema.coinLedger.userId, u.id), eq(schema.coinLedger.reason, 'referral')));

describe('never for a self-referral (PRD §9.8: the phone and the device are both new)', () => {
  it("a sign-up on the inviter's phone earns nothing after moving to a new phone before setup", async () => {
    const inviter = await newUser(h);
    const friend = await friendOf(inviter, { deviceId: inviter.deviceId });
    h.clock.advance(31_000);
    const moved = await h.signIn(friend.phone, { attestation: 'pass' });
    expect(moved.deviceId).not.toBe(inviter.deviceId);
    const as: User['as'] = (method, path, body) =>
      h.call(method, path, { token: moved.tokens.accessToken, body });
    await finishSetup({ ...friend, as });
    expect(await referralRow(friend)).toMatchObject({
      status: 'not_eligible',
      flags: ['repeat_device'],
      coinEntryId: null,
    });
    expect(await rewards(inviter)).toEqual([]);
  });

  it('signing in again on the same number with your own code refers nobody', async () => {
    const me = await newUser(h);
    h.clock.advance(31_000);
    const again = await h.signIn(me.phone, { referralCode: me.code, attestation: 'pass' });
    expect(again.user.id).toBe(me.id);
    const [row] = await h.db.select().from(schema.users).where(eq(schema.users.id, me.id));
    expect(row!.referredBy).toBeNull();
    await me.renew();
    await finishSetup(me);
    expect(await referralRow(me)).toBeUndefined();
    expect(await rewards(me)).toEqual([]);
  });
});

describe('never paid twice (PRD §9.8, §9.9)', () => {
  it('running the check again after setup adds no row and no coins', async () => {
    const inviter = await newUser(h);
    const friend = await friendOf(inviter);
    await finishSetup(friend);
    const before = await referralRow(friend);
    await h.db.transaction((tx) => qualifyReferral(tx, h.deps, friend.id, today()));
    // The setup saved again.
    expect((await friend.as('PUT', '/tracker/profile', { salaryDay: 5 })).status).toBe(200);
    expect(await referralRow(friend)).toEqual(before);
    expect((await rewards(inviter)).map((r) => r.coins)).toEqual([100]);
  });

  it('two approvals of a held referral at once pay once; the other is 409', async () => {
    const inviter = await newUser(h);
    const friend = await friendOf(inviter, { attestation: 'fail' });
    await finishSetup(friend);
    const { id } = (await referralRow(friend))!;
    const approve = (staff: string) =>
      h.db.transaction((tx) =>
        decideReferral(
          tx,
          h.deps,
          { referralId: id, decision: 'approve', reason: 'checked the signals', staff },
          today(),
        ),
      );
    const results = await Promise.allSettled([approve('a@test'), approve('b@test')]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({
      reason: { status: 409, code: 'referral_not_pending' },
    });
    expect((await rewards(inviter)).map((r) => r.coins)).toEqual([100]);
  });
});
