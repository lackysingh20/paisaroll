import { randomUUID } from 'node:crypto';
import { createGoal, createGoalDeposit } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { and, desc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { istDay, newUser, rs, setUpTracker, takeQuiz, type User } from './helpers';

// N15 and N20 from background deposits (owner, 2026-12-22; conflict log 95): a deposit is
// background when it reaches the server more than 5 minutes after its recorded time.
const h = useHarness();
const { notifications, assessments } = schema;
const MINUTE = 60_000;
beforeEach(() => h.clock.set('2027-01-04T05:30:00.000Z')); // 11:00 IST

async function trackedUser() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  return u;
}

async function newGoal(u: User, kind: 'custom' | 'emergency' = 'custom') {
  const res = await u.as(
    'POST',
    '/goals',
    kind === 'emergency'
      ? { kind }
      : {
          kind,
          tile: 'new_phone',
          name: 'New phone',
          targetPaise: rs(10_000),
          targetDate: '2027-06-06',
        },
  );
  expectContract(res, createGoal, 201);
  return res.body.id as string;
}

/** A deposit recorded `agoMs` before it is sent, on a phone whose clock is `skewMs` ahead. */
async function deposit(
  u: User,
  goalId: string,
  rupees: number,
  o: { agoMs?: number; skewMs?: number; key?: string; direction?: string; bare?: boolean } = {},
) {
  const phoneNow = h.clock.now().getTime() + (o.skewMs ?? 0);
  const res = await u.as(
    'POST',
    `/goals/${goalId}/deposits`,
    {
      direction: o.direction ?? 'deposit',
      amountPaise: rs(rupees),
      depositDate: istDay(h.clock.now()),
      ...(o.bare
        ? {}
        : {
            recordedAt: new Date(phoneNow - (o.agoMs ?? 0)).toISOString(),
            clientTime: new Date(phoneNow).toISOString(),
          }),
    },
    { 'idempotency-key': o.key ?? randomUUID() },
  );
  expectContract(res, createGoalDeposit, 201);
  return res.body;
}

const planned = (u: User, kind: 'N15' | 'N20') =>
  h.db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, u.id),
        eq(notifications.kind, kind),
        eq(notifications.status, 'scheduled'),
      ),
    );

async function latestAssessment(u: User) {
  const [row] = await h.db
    .select()
    .from(assessments)
    .where(eq(assessments.userId, u.id))
    .orderBy(desc(assessments.createdAt))
    .limit(1);
  return row!;
}

const LATE = { agoMs: 10 * MINUTE };

describe('N15 from a background deposit', () => {
  it('one crossing 50% plans one N15, and a retry of it plans no second', async () => {
    const u = await trackedUser();
    const goalId = await newGoal(u);
    const key = randomUUID();
    const first = await deposit(u, goalId, 6_000, { ...LATE, key });
    expect(first.milestonesCrossed).toEqual([25, 50]);
    h.clock.advance(MINUTE);
    expect(await deposit(u, goalId, 6_000, { ...LATE, key })).toEqual(first);
    expect(await planned(u, 'N15')).toMatchObject([{ dedupeKey: `N15:${goalId}:50` }]);
  });

  it('background starts after 5 minutes: exactly 5 is still in the app', async () => {
    const u = await trackedUser();
    const goalId = await newGoal(u);
    await deposit(u, goalId, 3_000, { agoMs: 5 * MINUTE });
    expect(await planned(u, 'N15')).toEqual([]);
    await deposit(u, goalId, 3_000, { agoMs: 5 * MINUTE + 1 });
    expect(await planned(u, 'N15')).toMatchObject([{ dedupeKey: `N15:${goalId}:50` }]);
  });

  it('an in-app deposit plans none: sent at once, from a wrong clock, or with no times', async () => {
    const u = await trackedUser();
    for (const o of [{}, { skewMs: -60 * MINUTE }, { skewMs: 60 * MINUTE }, { bare: true }]) {
      const res = await deposit(u, await newGoal(u), 6_000, o);
      expect(res.milestonesCrossed).toEqual([25, 50]);
    }
    expect(await planned(u, 'N15')).toEqual([]);
  });

  it('a wrong phone clock does not hide a late deposit', async () => {
    const u = await trackedUser();
    const goalId = await newGoal(u);
    await deposit(u, goalId, 3_000, { ...LATE, skewMs: 60 * MINUTE });
    expect(await planned(u, 'N15')).toHaveLength(1);
  });

  it('two deposits crossing 25% then 50% in one sync leave only 50% planned', async () => {
    const u = await trackedUser();
    const goalId = await newGoal(u);
    const other = await newGoal(u);
    await deposit(u, other, 3_000, LATE);
    await deposit(u, goalId, 3_000, LATE);
    await deposit(u, goalId, 3_000, LATE);
    const keys = (await planned(u, 'N15')).map((r) => r.dedupeKey).sort();
    expect(keys).toEqual([`N15:${goalId}:50`, `N15:${other}:25`].sort());
  });

  it('a background deposit crossing nothing, and a background withdrawal, plan none', async () => {
    const u = await trackedUser();
    const goalId = await newGoal(u);
    await deposit(u, goalId, 1_000, LATE);
    await deposit(u, goalId, 500, { ...LATE, direction: 'withdrawal' });
    expect(await planned(u, 'N15')).toEqual([]);
  });
});

describe('N20 from a background deposit', () => {
  it('a rise plans one N20, for the assessment that rose', async () => {
    const u = await trackedUser();
    const ef = await newGoal(u, 'emergency');
    const res = await deposit(u, ef, 50_000, LATE);
    expect(res.levelChange).toEqual({ from: 'grinder', to: 'strategist' });
    expect(await planned(u, 'N20')).toMatchObject([
      { dedupeKey: `N20:${(await latestAssessment(u)).id}` },
    ]);
  });

  it('a rise from an in-app deposit plans none (G9)', async () => {
    const u = await trackedUser();
    const res = await deposit(u, await newGoal(u, 'emergency'), 50_000);
    expect(res.levelChange).toEqual({ from: 'grinder', to: 'strategist' });
    expect(await planned(u, 'N20')).toEqual([]);
  });

  it('a fall plans none', async () => {
    const u = await trackedUser();
    const ef = await newGoal(u, 'emergency');
    // The last stored level was higher than today's answers give.
    await h.db
      .update(assessments)
      .set({ identity: 'strategist' })
      .where(eq(assessments.id, (await latestAssessment(u)).id));
    const res = await deposit(u, ef, 1_000, LATE);
    expect(res.levelChange).toEqual({ from: 'strategist', to: 'grinder' });
    expect(await planned(u, 'N20')).toEqual([]);
  });

  it('a later deposit in the same sync keeps the N20, moved to the newest assessment', async () => {
    const u = await trackedUser();
    const ef = await newGoal(u, 'emergency');
    await deposit(u, ef, 50_000, LATE);
    expect((await deposit(u, ef, 1_000, LATE)).levelChange).toBeNull();
    expect(await planned(u, 'N20')).toMatchObject([
      { dedupeKey: `N20:${(await latestAssessment(u)).id}` },
    ]);
  });
});
