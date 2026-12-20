import { randomUUID } from 'node:crypto';
import { createGoal, createGoalDeposit } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import type { TestSmsSender } from '../../../src/core/sms';
import {
  dispatchDue,
  planGoalMilestonePush,
  planLevelUpPush,
} from '../../../src/modules/notifications';
import { TestPushSender } from '../../../src/modules/notifications/push';
import { testJobsConfig } from '../../support/config';
import { DOC_VERSION, expectContract, useHarness } from '../../support/harness';
import { istDay, newUser, rs, setUpTracker, takeQuiz, type User } from './helpers';

// N15 goal milestone and N20 level up (notifications §2.6): background events only. V1 deposits
// are online only (offline-sync §1), so every crossing today is an in-app answer the app
// celebrates (G9) and plans nothing; the planners are ready for a background path (PROPOSED).
const h = useHarness();
const { notifications } = schema;
let push: TestPushSender;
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

async function optedIn() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  expect(
    (
      await u.as('PUT', '/consents/reminders', {
        status: 'granted',
        documentVersion: DOC_VERSION,
      })
    ).status,
  ).toBe(200);
  const token = `ExponentPushToken[${randomUUID()}]`;
  expect((await u.as('PUT', '/devices/push-token', { expoPushToken: token })).status).toBe(204);
  return { u, token };
}

async function phoneGoal(u: User) {
  const res = await u.as('POST', '/goals', {
    kind: 'custom',
    tile: 'new_phone',
    name: 'New phone',
    targetPaise: rs(15_000),
    targetDate: '2027-06-06',
  });
  expectContract(res, createGoal, 201);
  return res.body.id as string;
}

const rowsOf = (u: User, kinds: string[]) =>
  h.db
    .select()
    .from(notifications)
    .where(and(eq(notifications.userId, u.id), inArray(notifications.kind, kinds)));

const sentOf = (kind: string) => push.sent.filter((m) => m.data.kind === kind);
const plan = (fn: (at: Date) => Promise<unknown>) => fn(h.clock.now());

describe('N15 goal milestone (background)', () => {
  it('one push for the highest milestone crossed, §2.6 copy, to the goal', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const { u, token } = await optedIn();
    const goalId = await phoneGoal(u);
    await plan((at) =>
      planGoalMilestonePush(h.db, { userId: u.id, goalId, percents: [25, 50], at }),
    );
    await plan((at) => planGoalMilestonePush(h.db, { userId: u.id, goalId, percents: [50], at }));
    expect(await rowsOf(u, ['N15'])).toMatchObject([{ dedupeKey: `N15:${goalId}:50` }]);

    await dispatch();
    expect(sentOf('N15')).toEqual([
      expect.objectContaining({
        to: token,
        body: "You're 50% of the way to New phone!",
        data: expect.objectContaining({ url: `paisaroll://goals/${goalId}`, variant: 'v1' }),
      }),
    ]);
  });

  it('100% has its own copy', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const { u } = await optedIn();
    const goalId = await phoneGoal(u);
    await plan((at) =>
      planGoalMilestonePush(h.db, { userId: u.id, goalId, percents: [75, 100], at }),
    );
    await dispatch();
    expect(sentOf('N15')).toMatchObject([{ body: 'You did it: New phone is fully saved.' }]);
  });

  it('not sent for a goal deleted before it goes, nor with "Goals, levels and insights" off', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const { u } = await optedIn();
    const goalId = await phoneGoal(u);
    await plan((at) => planGoalMilestonePush(h.db, { userId: u.id, goalId, percents: [25], at }));
    expect((await u.as('DELETE', `/goals/${goalId}`)).status).toBe(204);
    await dispatch();
    expect(await rowsOf(u, ['N15'])).toMatchObject([
      { status: 'skipped', skipReason: 'not_relevant' },
    ]);

    const other = await phoneGoal(u);
    await h.db.insert(schema.notificationPrefs).values({ userId: u.id, goalsLevels: false });
    await plan((at) =>
      planGoalMilestonePush(h.db, { userId: u.id, goalId: other, percents: [25], at }),
    );
    await dispatch();
    expect(sentOf('N15')).toEqual([]);
    expect((await rowsOf(u, ['N15'])).map((r) => r.skipReason).sort()).toEqual([
      'not_relevant',
      'switched_off',
    ]);
  });

  it("held over quiet hours, and dropped when the day's 2 class-N pushes are used (rank 9)", async () => {
    h.clock.set(ist('2027-01-04', '23:00'));
    const { u } = await optedIn();
    const goalId = await phoneGoal(u);
    await plan((at) => planGoalMilestonePush(h.db, { userId: u.id, goalId, percents: [25], at }));
    await dispatch();
    expect(sentOf('N15')).toEqual([]);

    h.clock.set(ist('2027-01-05', '08:05'));
    const at = h.clock.now();
    await h.db.insert(notifications).values(
      (['N12', 'N16'] as const).map((kind) => ({
        userId: u.id,
        kind,
        channel: 'push' as const,
        dedupeKey: `${kind}:test`,
        scheduledFor: at,
        createdAt: at,
        status: 'sent' as const,
        sentAt: at,
      })),
    );
    await dispatch();
    expect(sentOf('N15')).toEqual([]);
    expect(await rowsOf(u, ['N15'])).toMatchObject([
      { status: 'skipped', skipReason: 'daily_cap' },
    ]);
  });
});

describe('N20 level up (background)', () => {
  const latestAssessment = async (u: User) =>
    (
      await h.db
        .select()
        .from(schema.assessments)
        .where(eq(schema.assessments.userId, u.id))
        .orderBy(desc(schema.assessments.createdAt))
        .limit(1)
    )[0]!;

  it('§2.6 copy and deep link, once per assessment', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const { u, token } = await optedIn();
    const a = await latestAssessment(u);
    await plan((at) => planLevelUpPush(h.db, { userId: u.id, assessmentId: a.id, at }));
    await plan((at) => planLevelUpPush(h.db, { userId: u.id, assessmentId: a.id, at }));
    await dispatch();
    expect(sentOf('N20')).toEqual([
      expect.objectContaining({
        to: token,
        body: 'Good news about your money level. Tap to see.',
        data: expect.objectContaining({ url: 'paisaroll://level-up', kind: 'N20' }),
      }),
    ]);
  });

  it('not sent once a newer assessment has replaced the one that rose', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const { u } = await optedIn();
    const a = await latestAssessment(u);
    await plan((at) => planLevelUpPush(h.db, { userId: u.id, assessmentId: a.id, at }));
    h.clock.advance(60_000);
    const version = (await u.as('GET', '/profile/financial')).body.version as number;
    expect((await takeQuiz(u, {}, version)).status).toBe(200);
    await dispatch();
    expect(sentOf('N20')).toEqual([]);
    expect(await rowsOf(u, ['N20'])).toMatchObject([
      { status: 'skipped', skipReason: 'not_relevant' },
    ]);
  });
});

describe('G9: an in-app deposit plans neither', () => {
  it('a deposit crossing milestones plans no N15 or N20', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const { u } = await optedIn();
    const goalId = await phoneGoal(u);
    const res = await u.as(
      'POST',
      `/goals/${goalId}/deposits`,
      { direction: 'deposit', amountPaise: rs(8_000), depositDate: istDay(h.clock.now()) },
      { 'idempotency-key': randomUUID() },
    );
    expectContract(res, createGoalDeposit, 201);
    expect(res.body.milestonesCrossed).toEqual([25, 50]);
    expect(await rowsOf(u, ['N15', 'N20'])).toEqual([]);
  });
});
