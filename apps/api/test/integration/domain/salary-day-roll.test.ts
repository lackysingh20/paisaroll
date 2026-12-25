import { getCurrentPlan } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import { expectContract, useHarness } from '../../support/harness';
import {
  answers,
  ev,
  expense,
  newUser,
  push,
  rs,
  setUpTracker,
  takeQuiz,
  type Member,
} from './helpers';

/**
 * The Roll on salary day, for a member who opens the app between midnight and the 00:10 close
 * (engine-spec §5.3 rule 3: the closing Roll is the next cycle's opening). The new cycle's plan is
 * made by whichever comes first, the member or the job, and must be the same either way.
 */
const h = useHarness();
const BEFORE_CLOSE = '2026-12-31T18:35:00.000Z'; // 1 January 2027, 00:05 IST
const CLOSE = '2026-12-31T18:40:00.000Z'; // 00:10 IST

/** A member with the parity plan (₹5,000 Lifestyle, ₹2,500 to the Roll) from 6 December. */
async function member(): Promise<Member> {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u); // salary day 1
  return u;
}

async function plan(u: Member) {
  const res = await u.as('GET', '/plan/current');
  expectContract(res, getCurrentPlan, 200);
  return res.body;
}

async function at(iso: string, ...members: Member[]) {
  h.clock.set(iso);
  for (const u of members) await u.refresh();
}

async function close(closed: number) {
  h.clock.set(CLOSE);
  await creditSalaries(h.deps);
  expect(await closeCycles(h.deps)).toMatchObject({ closed });
}

/** The plan without the assessment's id, which is different for every member. */
const same = ({ assessmentId: _, ...rest }: Record<string, unknown>) => rest;

describe('the Roll when the app is opened before the salary-day close', () => {
  it('opens at last month’s closing Roll, before the close and after it', async () => {
    const early = await member();
    const later = await member();

    await at(BEFORE_CLOSE, early, later);
    expect((await plan(early)).roll.openingPaise).toBe(rs(2_500));

    await close(2);
    const [a, b] = [await plan(early), await plan(later)];
    expect(b.roll.openingPaise).toBe(rs(2_500));
    expect(same(a)).toEqual(same(b));
  });

  it('counts what the month drew from the Roll', async () => {
    const early = await member();
    await push(h, early, [ev.create(h, expense(h, rs(6_000), { category: 'shopping' }))]);

    await at(BEFORE_CLOSE, early);
    expect((await plan(early)).roll.openingPaise).toBe(rs(1_500));
    await close(1);
    expect((await plan(early)).roll.openingPaise).toBe(rs(1_500));
  });

  it('follows a spend for last month added after the app was opened', async () => {
    const early = await member();
    await at(BEFORE_CLOSE, early);
    await plan(early);
    const late = expense(h, rs(6_000), { category: 'shopping', entryDate: '2026-12-31' });
    const pushed = await push(h, early, [ev.create(h, late)]);
    expect(pushed.body.results[0]).toMatchObject({ status: 'applied' });

    await close(1);
    expect((await plan(early)).roll.openingPaise).toBe(rs(1_500));
  });

  it('plans the month from that Roll: near the cap less goes in, and more is invested', async () => {
    const early = await member();
    const later = await member();
    await h.db.update(schema.monthlyPlans).set({ rollOpeningPaise: rs(46_000) });

    await at(BEFORE_CLOSE, early, later);
    await plan(early);
    await close(2);
    const [a, b] = [await plan(early), await plan(later)];
    // 1 × salary is ₹50,000 and ₹48,500 is held, so ₹1,500 fits.
    expect(b.roll).toMatchObject({ openingPaise: rs(48_500), contributionPaise: rs(1_500) });
    expect(same(a)).toEqual(same(b));
  });

  it('is right after an answer is changed in those ten minutes', async () => {
    const early = await member();
    await at(BEFORE_CLOSE, early);
    const saved = await early.as('PUT', '/profile/financial', {
      answers: answers({ life: 4_000 }),
      source: 'plan_inputs',
      baseVersion: 1,
    });
    expect(saved.status).toBe(200);

    await close(1);
    expect((await plan(early)).roll.openingPaise).toBe(rs(2_500));
  });

  it('keeps the plan’s salary when the salary is changed in those ten minutes', async () => {
    const early = await member();
    await at(BEFORE_CLOSE, early);
    const before = await plan(early);
    const saved = await early.as('PUT', '/profile/financial', {
      answers: answers({ salary: 80_000 }),
      source: 'plan_inputs',
      baseVersion: 1,
    });
    expect(saved.status).toBe(200);

    await close(1);
    const after = await plan(early);
    expect(after.planned).toEqual(before.planned); // from the next salary day (PRD §4.10 rule 8)
    expect(after.roll.openingPaise).toBe(rs(2_500));
  });

  it('is right when the app opens at the very moment of the close', async () => {
    const members: Member[] = [];
    while (members.length < 6) members.push(await member());
    await at(CLOSE, ...members);
    await Promise.all([closeCycles(h.deps, 2), ...members.map((u) => plan(u))]);

    for (const u of members) expect((await plan(u)).roll.openingPaise).toBe(rs(2_500));
    const rows = await h.db
      .select()
      .from(schema.monthlyPlans)
      .where(eq(schema.monthlyPlans.cycleStart, '2027-01-01'));
    expect(rows).toHaveLength(members.length);
  });

  it('a second run of the job changes nothing', async () => {
    const early = await member();
    await at(BEFORE_CLOSE, early);
    await plan(early);
    await close(1);
    const first = await plan(early);
    expect(await closeCycles(h.deps)).toMatchObject({ closed: 0, alreadyClosed: 1 });
    expect(await plan(early)).toEqual(first);
    const open = await h.db
      .select()
      .from(schema.monthlyPlans)
      .where(and(eq(schema.monthlyPlans.userId, early.id), eq(schema.monthlyPlans.status, 'open')));
    expect(open).toHaveLength(1);
  });
});
