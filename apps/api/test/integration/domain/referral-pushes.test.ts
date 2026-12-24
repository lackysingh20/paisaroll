import { schema } from '@paisaroll/db';
import type { LocalDate } from '@paisaroll/engine';
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import type { TestSmsSender } from '../../../src/core/sms';
import { dispatchDue } from '../../../src/modules/notifications';
import { TestPushSender } from '../../../src/modules/notifications/push';
import { decideReferral, referralsForReview } from '../../../src/modules/referrals';
import { testJobsConfig } from '../../support/config';
import { DOC_VERSION, useHarness } from '../../support/harness';
import { istDay, newUser, setUpTracker, takeQuiz } from './helpers';

const h = useHarness();
const { notifications, notificationPrefs } = schema;
type User = Awaited<ReturnType<typeof newUser>>;
let push: TestPushSender;
let tokens = 0;
beforeEach(() => {
  push = new TestPushSender('test');
});

const ist = (date: string, time: string) =>
  new Date(Date.parse(`${date}T${time}:00.000+05:30`)).toISOString();

const dispatch = () =>
  dispatchDue({
    ...buildJobDeps({
      config: testJobsConfig(),
      db: h.db,
      logger: h.deps.logger,
      clock: h.clock,
      smsSender: h.deps.smsSender as TestSmsSender,
    }),
    push,
  });

async function optIn(u: User) {
  const consent = await u.as('PUT', '/consents/reminders', {
    status: 'granted',
    documentVersion: DOC_VERSION,
  });
  expect(consent.status).toBe(200);
  // Counted, not random: a random UUID can hold 10 digits in a row, which reads as a phone number.
  const token = `ExponentPushToken[referral-pushes-${(tokens += 1)}]`;
  expect((await u.as('PUT', '/devices/push-token', { expoPushToken: token })).status).toBe(204);
}

async function inviter() {
  const u = await newUser(h);
  await optIn(u);
  return u;
}

const friendOf = (u: User, attestation = 'pass') =>
  newUser(h, { referralCode: u.code.toLowerCase(), attestation });

async function finishSetup(friend: User) {
  await takeQuiz(friend);
  expect((await setUpTracker(friend)).status).toBe(200);
}

const rowsOf = (u: User, kind: string) =>
  h.db
    .select()
    .from(notifications)
    .where(and(eq(notifications.userId, u.id), eq(notifications.kind, kind)));

const sentOf = (kind: string) => push.sent.filter((m) => m.data.kind === kind);

describe('N18 friend joined (notifications §2.7)', () => {
  it('is sent once, at the next dispatcher run after a friend signs up with the code', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const u = await inviter();
    await friendOf(u);
    await dispatch();
    expect(sentOf('N18')).toMatchObject([
      {
        body: 'A friend joined PaisaRoll with your invite.',
        data: { url: 'paisaroll://invite', kind: 'N18', variant: 'v1' },
      },
    ]);
    await dispatch();
    expect(sentOf('N18')).toHaveLength(1);
    expect(await rowsOf(u, 'N18')).toHaveLength(1);
    // The text never names the friend (§2.7).
    expect(JSON.stringify(push.sent)).not.toMatch(/\d{10}/);
  });

  it('one push per friend, rotating the copy', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const u = await inviter();
    await friendOf(u);
    await dispatch();
    await friendOf(u);
    await dispatch();
    expect(sentOf('N18').map((m) => m.body)).toEqual([
      'A friend joined PaisaRoll with your invite.',
      'Your invite worked: a friend just joined.',
    ]);
  });

  it('nothing for a sign-up without a code, or for the friend', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const u = await inviter();
    await newUser(h);
    const friend = await friendOf(u);
    await optIn(friend);
    await dispatch();
    expect(sentOf('N18')).toHaveLength(1);
    expect(await rowsOf(friend, 'N18')).toEqual([]);
  });

  it('in quiet hours, held to 8 am', async () => {
    h.clock.set(ist('2027-01-04', '23:00'));
    const u = await inviter();
    await friendOf(u);
    await dispatch();
    expect(sentOf('N18')).toEqual([]);
    h.clock.set(ist('2027-01-05', '08:00'));
    await dispatch();
    expect(sentOf('N18')).toHaveLength(1);
  });

  it('not sent with "Coins and invites" off', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const u = await inviter();
    await h.db.insert(notificationPrefs).values({ userId: u.id, coinsInvites: false });
    await friendOf(u);
    await dispatch();
    expect(sentOf('N18')).toEqual([]);
  });

  it('a friend who joined more than a day before the run is not announced late', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const u = await inviter();
    await friendOf(u);
    h.clock.set(ist('2027-01-05', '11:30'));
    await dispatch();
    expect(sentOf('N18')).toEqual([]);
  });
});

describe('N19 referral reward (notifications §2.7)', () => {
  it('planned when the friend qualifies and the inviter is paid; sent once', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const u = await inviter();
    const friend = await friendOf(u);
    await dispatch(); // N18
    h.clock.set(ist('2027-01-04', '12:00'));
    await friend.renew();
    await finishSetup(friend);
    await dispatch();
    await dispatch();
    expect(sentOf('N19')).toMatchObject([
      {
        body: '+100 coins: a friend you invited finished setting up.',
        data: { url: 'paisaroll://rewards', kind: 'N19', variant: 'v1' },
      },
    ]);
  });

  it('§5 criterion 4: earned at 10:30 pm, sent at 8 am', async () => {
    h.clock.set(ist('2027-01-04', '22:30'));
    const u = await inviter();
    const friend = await friendOf(u);
    await finishSetup(friend);
    await dispatch();
    expect(sentOf('N19')).toEqual([]);
    h.clock.set(ist('2027-01-05', '08:00'));
    await dispatch();
    expect(sentOf('N19')).toHaveLength(1);
  });

  it('none when nothing is paid: a held referral, until it is approved', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const u = await inviter();
    const friend = await friendOf(u, 'fail');
    await finishSetup(friend);
    await dispatch();
    expect(sentOf('N19')).toEqual([]);
    expect(await rowsOf(u, 'N19')).toEqual([]);

    const [held] = await referralsForReview(h.db, { limit: 10 });
    await h.db.transaction((tx) =>
      decideReferral(
        tx,
        h.deps,
        { referralId: held!.id, decision: 'approve', reason: 'checked', staff: 'staff-1' },
        istDay(h.clock.now()) as LocalDate,
      ),
    );
    await dispatch();
    expect(sentOf('N19')).toHaveLength(1);
  });

  it("none past the month's 5 paid referrals: nothing was paid", async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const u = await inviter();
    for (let i = 0; i < 6; i += 1) await finishSetup(await friendOf(u));
    expect(await rowsOf(u, 'N19')).toHaveLength(5);
  });

  it('none for a rejected referral', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const u = await inviter();
    const friend = await friendOf(u, 'fail');
    await finishSetup(friend);
    const [held] = await referralsForReview(h.db, { limit: 10 });
    await h.db.transaction((tx) =>
      decideReferral(
        tx,
        h.deps,
        { referralId: held!.id, decision: 'reject', reason: 'duplicate', staff: 'staff-1' },
        istDay(h.clock.now()) as LocalDate,
      ),
    );
    await dispatch();
    expect(sentOf('N19')).toEqual([]);
  });
});
