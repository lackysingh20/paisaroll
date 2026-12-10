import { getCurrentPlan, listPlanHistory } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { insertEntry, newUser, rs, setUpTracker, takeQuiz, type User } from './helpers';

const h = useHarness();

const planOf = async (u: User) => {
  const res = await u.as('GET', '/plan/current');
  expectContract(res, getCurrentPlan, 200);
  return res.body;
};

describe('monthly plan (PRD §6.5; D5)', () => {
  it('needs the quiz, then tracker setup', async () => {
    const u = await newUser(h);
    const noQuiz = await u.as('GET', '/plan/current');
    expectContract(noQuiz, getCurrentPlan, 404);
    expect(noQuiz.body.error.code).toBe('quiz_not_taken');

    await takeQuiz(u);
    const noTracker = await u.as('GET', '/plan/current');
    expectContract(noTracker, getCurrentPlan, 404);
    expect(noTracker.body.error.code).toBe('tracker_not_set_up');
  });

  it('makes this cycle the parity plan with no Roll carried in yet', async () => {
    const u = await newUser(h);
    const quiz = await takeQuiz(u);
    await setUpTracker(u);
    expect(await planOf(u)).toEqual({
      cycle: { start: '2026-12-01', end: '2026-12-31' },
      status: 'open',
      provisional: false,
      assessmentId: quiz.body.assessment.id,
      planned: expect.objectContaining({
        essentialsPaise: rs(23_500),
        emergencyPaise: rs(7_500),
        lifestylePaise: rs(5_000),
        rollPaise: rs(2_500),
        investmentPaise: rs(11_500),
      }),
      roll: expect.objectContaining({
        openingPaise: 0,
        contributionPaise: rs(2_500),
        spentPaise: 0,
        excessPaise: 0,
      }),
      emergency: { openingPaise: 0, contributionPaise: rs(7_500) },
    });
  });

  it('draws the Roll only for lifestyle spend above plan; essentials never touch it (D5)', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u);
    h.clock.advance(60_000);
    const on = '2026-12-06';

    await insertEntry(h, u.id, { amountPaise: rs(30_000), category: 'rent', entryDate: on });
    expect((await planOf(u)).roll).toMatchObject({ spentPaise: 0, excessPaise: 0 });

    await insertEntry(h, u.id, { amountPaise: rs(6_000), category: 'fun', entryDate: on });
    expect((await planOf(u)).roll).toMatchObject({ spentPaise: rs(1_000), excessPaise: 0 });

    await insertEntry(h, u.id, { amountPaise: rs(3_000), category: 'eating_out', entryDate: on });
    expect((await planOf(u)).roll).toMatchObject({
      spentPaise: rs(2_500),
      excessPaise: rs(1_500),
    });
  });

  it('pages through earlier cycles, newest first', async () => {
    const u = await newUser(h);
    const empty = await u.as('GET', '/plan/history');
    expectContract(empty, listPlanHistory, 200);
    expect(empty.body).toEqual({ plans: [], nextCursor: null });

    await takeQuiz(u);
    await setUpTracker(u);
    await planOf(u);
    const [current] = await h.db
      .select()
      .from(schema.monthlyPlans)
      .where(eq(schema.monthlyPlans.userId, u.id));
    const base = { ...current!, id: undefined }; // a new id per copy
    for (const [start, end] of [
      ['2026-11-01', '2026-11-30'],
      ['2026-10-01', '2026-10-31'],
      ['2026-09-01', '2026-09-30'],
    ] as const) {
      await h.db
        .insert(schema.monthlyPlans)
        .values({ ...base, cycleStart: start, cycleEnd: end, status: 'closed' });
    }

    const page1 = await u.as('GET', '/plan/history?limit=2');
    expectContract(page1, listPlanHistory, 200);
    expect(page1.body.plans.map((p: { cycle: { start: string } }) => p.cycle.start)).toEqual([
      '2026-11-01',
      '2026-10-01',
    ]);
    expect(page1.body.nextCursor).not.toBeNull();

    const page2 = await u.as(
      'GET',
      `/plan/history?limit=2&cursor=${encodeURIComponent(page1.body.nextCursor)}`,
    );
    expectContract(page2, listPlanHistory, 200);
    expect(page2.body.plans.map((p: { cycle: { start: string } }) => p.cycle.start)).toEqual([
      '2026-09-01',
    ]);
    expect(page2.body.nextCursor).toBeNull();

    // Another user's history is their own.
    const other = await newUser(h);
    expect((await other.as('GET', '/plan/history')).body.plans).toEqual([]);
  });
});
