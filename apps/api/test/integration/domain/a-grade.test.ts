/**
 * The A Grade badge (PRD §9.7 "an overall A report card"; conflict-log 107 C6): awarded only at
 * month close, for the cycle that just closed, never for a "so far" grade mid-cycle.
 */
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { closeCycles } from '../../../src/modules/cycle-close';
import { useHarness } from '../../support/harness';
import { insertEntry, newUser, rs, setUpTracker, type User } from './helpers';

const h = useHarness();
const SALARY = { salaryPaise: rs(50_000) };

/** A time of day (IST) on a date; `renew` keeps the users' tokens fresh across the jump. */
async function at(date: string, time: string, ...users: User[]) {
  h.clock.set(new Date(`${date}T${time}:00+05:30`).toISOString());
  for (const u of users) await u.renew();
}
const food = (u: User, entryDate: string, rupees: number) =>
  insertEntry(h, u.id, { amountPaise: rs(rupees), entryDate, category: 'food' });
const badges = (userId: string) =>
  h.db.select().from(schema.userBadges).where(eq(schema.userBadges.userId, userId));

/** Salary day 6 from 6 Dec (as insights GR-1): three ₹1,000 cycles, then the graded one. */
async function graded(lastCycleRupees: number) {
  await at('2026-12-06', '10:00');
  const u = await newUser(h);
  await setUpTracker(u, { salaryDay: 6, ...SALARY });
  await food(u, '2026-12-06', 1_000);
  await food(u, '2027-01-06', 1_000);
  await food(u, '2027-02-06', 1_000);
  await food(u, '2027-03-06', lastCycleRupees);
  return u;
}

describe('A Grade badge (CL 107 C6)', () => {
  it('is awarded at the close of a cycle graded A, with the cycle as its ref', async () => {
    const u = await graded(1_000);
    await at('2027-04-05', '10:00', u);
    // Mid-cycle "so far" grades never award it.
    expect(await badges(u.id)).toEqual([]);
    await at('2027-04-06', '00:10', u);
    await closeCycles(h.deps);
    const got = await badges(u.id);
    expect(got.map((b) => [b.badge, b.ref])).toEqual([['a_grade', '2027-03-06']]);
  });

  it('is not awarded for a cycle graded below A', async () => {
    const u = await graded(1_300);
    await at('2027-04-06', '00:10', u);
    await closeCycles(h.deps);
    expect((await badges(u.id)).map((b) => b.badge)).not.toContain('a_grade');
  });
});
