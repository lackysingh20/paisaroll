import { schema } from '@paisaroll/db';
import type { LocalDate } from '@paisaroll/engine';
import { and, eq } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { decideReferral } from '../../../src/modules/referrals';
import { useHarness } from '../../support/harness';
import { istDay, newUser, setUpTracker, takeQuiz } from './helpers';

/** Coins stop while an account waits for deletion (retention.md §7.2 step 5; owner, 2026-12-24). */
const h = useHarness();
type User = Awaited<ReturnType<typeof newUser>>;

const setStatus = (u: User, status: 'active' | 'deletion_scheduled') =>
  h.db.update(schema.users).set({ status }).where(eq(schema.users.id, u.id));

async function friendSetsUp(inviter: User, attestation: string) {
  const friend = await newUser(h, { referralCode: inviter.code, attestation });
  await takeQuiz(friend);
  expect((await setUpTracker(friend)).status).toBe(200);
  const [row] = await h.db
    .select()
    .from(schema.referrals)
    .where(eq(schema.referrals.friendId, friend.id));
  return row!;
}
const rewards = (u: User) =>
  h.db
    .select()
    .from(schema.coinLedger)
    .where(and(eq(schema.coinLedger.userId, u.id), eq(schema.coinLedger.reason, 'referral')));
const pushes = (u: User) =>
  h.db
    .select()
    .from(schema.notifications)
    .where(and(eq(schema.notifications.userId, u.id), eq(schema.notifications.kind, 'N19')));

it('a friend who finishes setup pays a waiting inviter nothing, and plans no push', async () => {
  const inviter = await newUser(h);
  await setStatus(inviter, 'deletion_scheduled');
  expect(await friendSetsUp(inviter, 'pass')).toMatchObject({
    status: 'not_eligible',
    flags: [],
    coinEntryId: null,
  });
  expect(await rewards(inviter)).toEqual([]);
  expect(await pushes(inviter)).toEqual([]);

  // Keeping the account doesn't pay for that friend; the next one pays as usual.
  await setStatus(inviter, 'active');
  expect(await friendSetsUp(inviter, 'pass')).toMatchObject({ status: 'rewarded' });
  expect(await rewards(inviter)).toHaveLength(1);
});

it('approving a held referral pays a waiting inviter nothing', async () => {
  const inviter = await newUser(h);
  const held = await friendSetsUp(inviter, 'fail');
  expect(held.status).toBe('pending_review');
  await setStatus(inviter, 'deletion_scheduled');
  const item = await h.db.transaction((tx) =>
    decideReferral(
      tx,
      h.deps,
      { referralId: held.id, decision: 'approve', reason: 'Checked by hand', staff: 'staff:test' },
      istDay(h.clock.now()) as LocalDate,
    ),
  );
  expect(item).toMatchObject({ status: 'approved', flags: held.flags });
  expect(await rewards(inviter)).toEqual([]);
  expect(await pushes(inviter)).toEqual([]);
});
