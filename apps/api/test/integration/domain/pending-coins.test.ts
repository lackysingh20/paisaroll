import { listPendingCoins } from '@paisaroll/contracts';
import type { LocalDate } from '@paisaroll/engine';
import { describe, expect, it } from 'vitest';
import { decideReferral, referralsForReview } from '../../../src/modules/referrals';
import { expectContract, useHarness } from '../../support/harness';
import { istDay, newUser, setUpTracker, takeQuiz, type User } from './helpers';

// GET /coins/pending: referral coins held for review, so P-Rewards history can label them
// pending (PRD §9.3 "Pending items are labelled until the server confirms").
const h = useHarness();
const DAY = 86_400_000;

type Inviter = Awaited<ReturnType<typeof newUser>>;

async function friendFinishes(inviter: Inviter, attestation: string) {
  const friend = await newUser(h, { referralCode: inviter.code.toLowerCase(), attestation });
  await takeQuiz(friend);
  expect((await setUpTracker(friend)).status).toBe(200);
  return friend;
}

async function pendingOf(u: User) {
  const res = await u.as('GET', '/coins/pending');
  expectContract(res, listPendingCoins, 200);
  return res.body as {
    items: { id: string; reason: string; coins: number; heldOn: string; expectedOn: string }[];
  };
}

const today = () => istDay(h.clock.now()) as LocalDate;

describe('GET /coins/pending (held referral coins)', () => {
  it('empty when nothing is held', async () => {
    const u = await newUser(h);
    expect(await pendingOf(u)).toEqual({ items: [] });
  });

  it('lists each held referral with 100 coins, the day it was held and the expected day', async () => {
    h.clock.set('2027-01-04T05:30:00.000Z'); // 11:00 IST, 4 Jan
    const inviter = await newUser(h);
    await friendFinishes(inviter, 'fail');
    h.clock.set('2027-01-06T05:30:00.000Z');
    await inviter.renew();
    await friendFinishes(inviter, 'none');
    await friendFinishes(inviter, 'pass'); // paid at once: not pending

    const { items } = await pendingOf(inviter);
    expect(items).toEqual([
      {
        id: expect.any(String),
        reason: 'referral',
        coins: 100,
        heldOn: '2027-01-06',
        expectedOn: '2027-01-13',
      },
      {
        id: expect.any(String),
        reason: 'referral',
        coins: 100,
        heldOn: '2027-01-04',
        expectedOn: '2027-01-11',
      },
    ]);
    // Matches the balance card's "+N pending".
    const coins = await inviter.as('GET', '/coins');
    expect(coins.body.pendingCoins).toBe(200);
    // Never names the friend.
    expect(Object.keys(items[0]!).sort()).toEqual(
      ['coins', 'expectedOn', 'heldOn', 'id', 'reason'].sort(),
    );
  });

  it('a review running late: the expected day is today, never a day gone by', async () => {
    h.clock.set('2027-01-04T05:30:00.000Z');
    const inviter = await newUser(h);
    await friendFinishes(inviter, 'fail');
    h.clock.set(new Date(h.clock.now().getTime() + 20 * DAY).toISOString());
    await inviter.renew();
    expect((await pendingOf(inviter)).items).toMatchObject([
      { heldOn: '2027-01-04', expectedOn: '2027-01-24' },
    ]);
  });

  it('leaves the list once decided, approved or rejected', async () => {
    const inviter = await newUser(h);
    await friendFinishes(inviter, 'fail');
    await friendFinishes(inviter, 'fail');
    const held = await referralsForReview(h.db, { limit: 10 });
    await h.db.transaction(async (tx) => {
      await decideReferral(
        tx,
        h.deps,
        { referralId: held[0]!.id, decision: 'approve', reason: 'ok', staff: 's' },
        today(),
      );
      await decideReferral(
        tx,
        h.deps,
        { referralId: held[1]!.id, decision: 'reject', reason: 'dup', staff: 's' },
        today(),
      );
    });
    expect(await pendingOf(inviter)).toEqual({ items: [] });
  });

  it("shows only the caller's own (IDOR); the friend sees nothing", async () => {
    const inviter = await newUser(h);
    const friend = await friendFinishes(inviter, 'fail');
    const other = await newUser(h);
    expect((await pendingOf(inviter)).items).toHaveLength(1);
    expect(await pendingOf(other)).toEqual({ items: [] });
    expect(await pendingOf(friend)).toEqual({ items: [] });
  });
});
