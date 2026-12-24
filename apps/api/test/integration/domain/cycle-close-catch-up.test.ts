import { schema } from '@paisaroll/db';
import type { LocalDate } from '@paisaroll/engine';
import { asc, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { closeCycle, closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import { scheduleSalaryDayPushes } from '../../../src/modules/notifications';
import { getTrackerRow } from '../../../src/modules/tracker';
import { lockUser } from '../../../src/modules/tracker/lock';
import { useHarness } from '../../support/harness';
import {
  ev,
  expense,
  istDay,
  newUser,
  push,
  rs,
  setUpTracker,
  takeQuiz,
  type Member,
} from './helpers';

/**
 * A close that never ran: the job was down on salary day, or the account was waiting to be deleted.
 * The next night's run closes what was missed, and leaves the member as if it had run on time.
 */
const h = useHarness();
const { assessments, coinLedger, entries, monthlyPlans, monthlySummaries, notifications, users } =
  schema;

/** Salary day 1, tracking from 6 December, Lifestyle ₹5,000 and ₹2,500 to the Roll each month. */
async function member(salaryDay = 1): Promise<Member> {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u, { salaryDay });
  return u;
}
/** 00:10 IST on `day`, with both salary-day jobs. */
async function night(day: string) {
  h.clock.set(`${day}T00:10:00+05:30`);
  await creditSalaries(h.deps);
  return closeCycles(h.deps);
}
/** The close as it runs for one member, on time. */
async function closeOnly(u: Member, day: string) {
  h.clock.set(`${day}T00:10:00+05:30`);
  await h.db.transaction(async (tx) => {
    await lockUser(tx, u.id);
    await closeCycle(tx, h.deps, (await getTrackerRow(tx, u.id))!, day as LocalDate);
  });
}
async function spend(u: Member, day: string, rupees: number) {
  h.clock.set(`${day}T12:00:00+05:30`);
  await u.refresh();
  const e = expense(h, rs(rupees), { category: 'shopping', entryDate: istDay(h.clock.now()) });
  const res = await push(h, u, [ev.create(h, e)]);
  expect(res.body.results[0]).toMatchObject({ status: 'applied' });
}
const summaries = (u: Member) =>
  h.db
    .select()
    .from(monthlySummaries)
    .where(eq(monthlySummaries.userId, u.id))
    .orderBy(asc(monthlySummaries.cycleStart));
const starts = async (u: Member) => (await summaries(u)).map((s) => s.cycleStart);

/** What a member has after the closes, without ids and the moment each row was written. */
async function books(u: Member) {
  const plans = await h.db
    .select()
    .from(monthlyPlans)
    .where(eq(monthlyPlans.userId, u.id))
    .orderBy(asc(monthlyPlans.cycleStart));
  const coins = await h.db.select().from(coinLedger).where(eq(coinLedger.userId, u.id));
  const salaries = await h.db.select().from(entries).where(eq(entries.userId, u.id));
  const [latest] = await h.db
    .select({ identity: assessments.identity })
    .from(assessments)
    .where(eq(assessments.userId, u.id))
    .orderBy(asc(assessments.createdAt))
    .then((rows) => rows.slice(-1));
  return {
    summaries: (await summaries(u)).map(
      ({ id: _i, userId: _u, createdAt: _c, updatedAt: _d, ...rest }) => rest,
    ),
    plans: plans.map(
      ({ id: _i, userId: _u, assessmentId: _a, createdAt: _c, closedAt: _d, ...rest }) => rest,
    ),
    coins: coins.map((c) => `${c.reason} ${c.coins} ${c.ref ?? ''}`).sort(),
    salaries: salaries
      .filter((e) => e.type === 'salary')
      .map((e) => `${e.entryDate} ${e.amountPaise}`)
      .sort(),
    identity: latest!.identity,
  };
}

describe('a close that was missed', () => {
  it('is done the next night, once, with the salary that came that day', async () => {
    const u = await member();
    await spend(u, '2026-12-30', 200); // a salary counts when something was logged in the 5 days before
    expect(await night('2027-01-02')).toEqual({
      closed: 0,
      alreadyClosed: 0,
      notTracked: 0,
      caughtUp: 1,
    });
    expect(await starts(u)).toEqual(['2026-12-01']);
    const after = await books(u);
    expect(after.salaries).toEqual([`2027-01-01 ${rs(50_000)}`]);

    expect(await night('2027-01-02')).toEqual({ closed: 0, alreadyClosed: 0, notTracked: 0 });
    expect(await night('2027-01-03')).toEqual({ closed: 0, alreadyClosed: 0, notTracked: 0 });
    expect(await books(u)).toEqual(after);
  });

  it('leaves the same books as closes that ran on time, whether or not the app was opened', async () => {
    const [onTime, away, opened] = [await member(), await member(), await member()];
    const all = [onTime, away, opened];
    for (const u of all) await spend(u, '2026-12-20', 6_000);
    await closeOnly(onTime, '2027-01-01');
    h.clock.set('2027-01-04T10:00:00+05:30');
    await opened.refresh();
    expect((await opened.as('GET', '/plan/current')).status).toBe(200);
    for (const u of all) await spend(u, '2027-01-15', 5_500);
    await closeOnly(onTime, '2027-02-01');

    expect(await night('2027-02-02')).toMatchObject({ closed: 0, caughtUp: 4 });
    const right = await books(onTime);
    expect(right.summaries.map((s) => s.rollCarriedPaise)).toEqual([rs(1_500), rs(3_500)]);
    expect(right.plans.map((p) => p.rollOpeningPaise)).toEqual([0, rs(1_500), rs(3_500)]);
    expect(await books(away)).toEqual(right);
    expect(await books(opened)).toEqual(right);
  });

  it('is done with the month that ends today, oldest first', async () => {
    const u = await member();
    expect(await night('2027-02-01')).toEqual({
      closed: 1,
      alreadyClosed: 0,
      notTracked: 0,
      caughtUp: 1,
    });
    const [first, second] = await summaries(u);
    expect([first!.rollCarriedPaise, second!.rollCarriedPaise]).toEqual([rs(2_500), rs(5_000)]);
    expect(second!.identityBefore).toBe(first!.identityAfter);
  });

  it('goes back 3 months and no further', async () => {
    const u = await member();
    expect(await night('2027-05-15')).toMatchObject({ caughtUp: 3 });
    expect(await starts(u)).toEqual(['2027-02-01', '2027-03-01', '2027-04-01']);
    expect(await night('2027-05-16')).toEqual({ closed: 0, alreadyClosed: 0, notTracked: 0 });
  });

  it('finds the month-end salary dates', async () => {
    const u = await member(31);
    expect(await night('2027-03-01')).toMatchObject({ closed: 0, caughtUp: 3 });
    const rows = await summaries(u);
    expect(rows.map((s) => `${s.cycleStart} ${s.cycleEnd}`)).toEqual([
      '2026-11-30 2026-12-30',
      '2026-12-31 2027-01-30',
      '2027-01-31 2027-02-27',
    ]);
  });

  it('is nothing for a member who set up after it ended', async () => {
    const u = await member();
    expect(await night('2026-12-07')).toEqual({ closed: 0, alreadyClosed: 0, notTracked: 0 });
    expect(await starts(u)).toEqual([]);
  });

  it('sends no "your salary is in" push', async () => {
    const u = await member();
    await night('2027-01-02');
    await scheduleSalaryDayPushes(h.deps);
    const sent = await h.db.select().from(notifications).where(eq(notifications.userId, u.id));
    expect(sent.filter((n) => n.dedupeKey.startsWith('salary_day:'))).toEqual([]);
  });
});

it('an account waiting to be deleted is left alone, and caught up once the member keeps it', async () => {
  const u = await member();
  const status = (s: 'active' | 'deletion_scheduled') =>
    h.db.update(users).set({ status: s }).where(eq(users.id, u.id));
  await status('deletion_scheduled');
  await night('2027-01-01');
  await night('2027-01-02');
  expect(await starts(u)).toEqual([]);
  await status('active');
  expect(await night('2027-01-03')).toMatchObject({ caughtUp: 1 });
  expect(await starts(u)).toEqual(['2026-12-01']);
});
