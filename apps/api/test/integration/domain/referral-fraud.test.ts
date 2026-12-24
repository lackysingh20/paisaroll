import { schema } from '@paisaroll/db';
import type { LocalDate } from '@paisaroll/engine';
import { and, count, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { decideReferral } from '../../../src/modules/referrals';
import { useHarness } from '../../support/harness';
import { istDay, newUser, setUpTracker, takeQuiz } from './helpers';

/**
 * Ways to be paid for an invite that isn't a new person, or more than 5 times a month (PRD §9.8;
 * engine-spec §12.5). The ordinary rules are in referrals.test.ts and referral-rules.test.ts.
 */
const h = useHarness();
type User = Awaited<ReturnType<typeof newUser>>;

const friendOf = (inviter: User, options: { attestation?: string; deviceId?: string } = {}) =>
  newUser(h, { referralCode: inviter.code, attestation: 'pass', ...options });
const setUp = async (u: User) => expect((await setUpTracker(u)).status).toBe(200);

async function rewards(u: User) {
  const [row] = await h.db
    .select({ n: count() })
    .from(schema.coinLedger)
    .where(and(eq(schema.coinLedger.userId, u.id), eq(schema.coinLedger.reason, 'referral')));
  return row!.n;
}
const outcomes = async (u: User) =>
  (await h.db.select().from(schema.referrals).where(eq(schema.referrals.referrerId, u.id)))
    .map((r) => [r.status, ...r.flags].join(' '))
    .sort();

/** `n` friends who have done the quiz and not the setup that decides the referral. */
async function friends(inviter: User, n: number, attestation = 'pass') {
  const all: User[] = [];
  for (let i = 0; i < n; i++) all.push(await friendOf(inviter, { attestation }));
  await Promise.all(all.map((u) => takeQuiz(u)));
  return all;
}

const approve = (id: string) =>
  h.db.transaction((tx) =>
    decideReferral(
      tx,
      h.deps,
      { referralId: id, decision: 'approve', reason: 'checked the signals', staff: 'a@test' },
      istDay(h.clock.now()) as LocalDate,
    ),
  );

describe('5 rewards a month, however many arrive at once', () => {
  it('8 friends finishing setup together: 5 paid, 3 past the cap', async () => {
    const inviter = await newUser(h);
    const all = await friends(inviter, 8);
    await Promise.all(all.map(setUp));
    expect(await rewards(inviter)).toBe(5);
    expect(await outcomes(inviter)).toEqual([
      ...Array(3).fill('not_eligible monthly_cap'),
      ...Array(5).fill('rewarded'),
    ]);
    const pushes = await h.db
      .select()
      .from(schema.notifications)
      .where(
        and(eq(schema.notifications.userId, inviter.id), eq(schema.notifications.kind, 'N19')),
      );
    expect(pushes).toHaveLength(5);
  });

  it('with room for one, staff approvals and a friend’s setup together pay one', async () => {
    const inviter = await newUser(h);
    const paid = await friends(inviter, 4);
    for (const f of paid) await setUp(f);
    const held = await friends(inviter, 3, 'fail');
    for (const f of held) await setUp(f);
    const [last] = await friends(inviter, 1);
    const waiting = await h.db
      .select({ id: schema.referrals.id })
      .from(schema.referrals)
      .where(eq(schema.referrals.status, 'pending_review'));
    expect(waiting).toHaveLength(3);
    expect(await rewards(inviter)).toBe(4);
    await Promise.all([...waiting.map((r) => approve(r.id)), setUp(last!)]);
    expect(await rewards(inviter)).toBe(5);
    expect((await outcomes(inviter)).filter((o) => o.startsWith('rewarded'))).toHaveLength(5);
  });
});

describe('one phone counts once', () => {
  it('two sign-ups on one phone, then both finish setup at once: nobody is paid for', async () => {
    const inviter = await newUser(h);
    const first = await friendOf(inviter);
    const second = await friendOf(inviter, { deviceId: first.deviceId });
    // The second sign-in ended the first's session; its own number brings it back on a new phone.
    h.clock.advance(31_000);
    const back = await h.signIn(first.phone, { attestation: 'pass' });
    const as: User['as'] = (method, path, body) =>
      h.call(method, path, { token: back.tokens.accessToken, body });
    const both = [{ ...first, as }, second];
    await Promise.all(both.map((u) => takeQuiz(u)));
    await Promise.all(both.map(setUp));
    expect(await rewards(inviter)).toBe(0);
    expect(await outcomes(inviter)).toEqual(Array(2).fill('not_eligible repeat_device'));
  });

  it('a second friend on the phone of one already paid for earns nothing', async () => {
    const inviter = await newUser(h);
    const first = await friendOf(inviter);
    await takeQuiz(first);
    await setUp(first);
    const second = await friendOf(inviter, { deviceId: first.deviceId });
    await takeQuiz(second);
    await setUp(second);
    expect(await rewards(inviter)).toBe(1);
    expect(await outcomes(inviter)).toEqual(['not_eligible repeat_device', 'rewarded']);
  });
});

describe('one number counts once', () => {
  it('the inviter’s own old number, after moving their account to another, earns nothing', async () => {
    const inviter = await newUser(h);
    const next = '+919700000001';
    h.clock.advance(31_000);
    const sent = await inviter.as('POST', '/auth/otp/send', {
      phone: next,
      deviceId: inviter.deviceId,
      purpose: 'phone_change',
    });
    const moved = await inviter.as('POST', '/me/phone', {
      phone: next,
      otpRequestId: sent.body.otpRequestId,
      code: h.sender.lastCodeFor(next),
    });
    expect(moved.status).toBe(200);
    // The old number signs up again, on a second phone, with the inviter's own code.
    const again = await h.signIn(inviter.phone, {
      referralCode: inviter.code,
      attestation: 'pass',
    });
    expect(again.isNewUser).toBe(true);
    const as: User['as'] = (method, path, body) =>
      h.call(method, path, { token: again.tokens.accessToken, body });
    const self = { ...inviter, id: again.user.id, as };
    await takeQuiz(self);
    await setUp(self);
    expect(await rewards(inviter)).toBe(0);
    expect(await outcomes(inviter)).toEqual(['not_eligible repeat_phone']);
  });
});
