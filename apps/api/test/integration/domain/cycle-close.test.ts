import { schema } from '@paisaroll/db';
import { addDays, type LocalDate } from '@paisaroll/engine';
import { and, asc, eq, ne } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { closeCycles, creditSalaries, salaryDaysOn } from '../../../src/modules/cycle-close';
import { useHarness } from '../../support/harness';
import { insertEntry, newUser, rs, setUpTracker, takeQuiz, type User } from './helpers';

const h = useHarness();
const { entries, monthlyPlans, monthlySummaries, coinLedger, assessments, trackerProfiles, users } =
  schema;

/** An IST wall-clock time on a date, as the FakeClock's UTC instant. */
const ist = (date: string, time: string) =>
  new Date(Date.parse(`${date}T${time}:00.000+05:30`)).toISOString();

async function at(date: string, time = '10:00', ...us: User[]) {
  h.clock.set(ist(date, time));
  for (const u of us) await u.renew();
}

async function trackedUser(date: string, salaryDay = 1) {
  await at(date);
  const u = await newUser(h);
  await takeQuiz(u);
  const res = await setUpTracker(u, { salaryDay, balancePaise: rs(40_000) });
  expect(res.status).toBe(200);
  return u;
}

/** An expense dated and logged at 10:00 IST on `date`. */
const spend = (u: User, date: string, rupees: number, category: 'food' | 'shopping' = 'food') =>
  insertEntry(h, u.id, {
    amountPaise: rs(rupees),
    category,
    entryDate: date,
    at: new Date(ist(date, '10:00')),
  });

const salaryRows = (userId: string) =>
  h.db
    .select()
    .from(entries)
    .where(and(eq(entries.userId, userId), eq(entries.type, 'salary')));

describe('salary days', () => {
  it('29–31 fall on the last day of a short month; other days only on their own date', () => {
    expect(salaryDaysOn('2027-02-28' as LocalDate)).toEqual([28, 29, 30, 31]);
    expect(salaryDaysOn('2028-02-29' as LocalDate)).toEqual([29, 30, 31]);
    expect(salaryDaysOn('2027-04-30' as LocalDate)).toEqual([30, 31]);
    expect(salaryDaysOn('2027-03-30' as LocalDate)).toEqual([30]);
    expect(salaryDaysOn('2027-03-31' as LocalDate)).toEqual([31]);
  });
});

describe('job salary-credit (engine-spec §11.3; architecture §4.4)', () => {
  it('credits once on salary day when something was logged in the 5 days before, at 00:00 not 23:59', async () => {
    const u = await trackedUser('2027-01-10');
    await spend(u, '2027-01-28', 300);

    await at('2027-01-31', '23:59');
    expect(await creditSalaries(h.deps)).toEqual({ credited: 0, skipped: 0, notDue: 0 });
    expect(await salaryRows(u.id)).toHaveLength(0);

    await at('2027-02-01', '00:00', u);
    expect(await creditSalaries(h.deps)).toEqual({ credited: 1, skipped: 0, notDue: 0 });
    await at('2027-02-01', '00:05', u);
    expect(await creditSalaries(h.deps)).toEqual({ credited: 1, skipped: 0, notDue: 0 });

    const rows = await salaryRows(u.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      amountPaise: rs(50_000),
      entryDate: '2027-02-01',
      source: 'system',
      category: null,
      deleted: false,
    });
    // The balance counts the credit once: 40,000 − 300 + 50,000.
    const summary = await u.as('GET', '/tracker/summary');
    expect(summary.body).toMatchObject({ balancePaise: rs(89_700), outdated: null });
  });

  it('skips the credit and marks the balance outdated when nothing was logged in the 5 days', async () => {
    const u = await trackedUser('2027-01-10');
    await spend(u, '2027-01-26', 300); // 6 days before: outside the look-back

    await at('2027-02-01', '00:05', u);
    expect(await creditSalaries(h.deps)).toEqual({ credited: 0, skipped: 1, notDue: 0 });
    expect(await creditSalaries(h.deps)).toEqual({ credited: 0, skipped: 1, notDue: 0 });
    expect(await salaryRows(u.id)).toHaveLength(0);
    const [row] = await h.db.select().from(trackerProfiles).where(eq(trackerProfiles.userId, u.id));
    expect(row!.outdatedReason).toBe('salary_not_credited');
    const summary = await u.as('GET', '/tracker/summary');
    expect(summary.body).toMatchObject({ outdated: 'salary_not_credited' });
  });

  it('salary days 28–31 are all due on 28 February; 27 is not', async () => {
    const due = [];
    for (const day of [27, 28, 29, 30, 31]) {
      const u = await trackedUser('2027-02-10', day);
      await spend(u, '2027-02-25', 100);
      due.push(u);
    }
    await at('2027-02-28', '00:05');
    expect(await creditSalaries(h.deps)).toEqual({ credited: 4, skipped: 0, notDue: 0 });
    expect(await salaryRows(due[0]!.id)).toHaveLength(0);
    for (const u of due.slice(1)) expect(await salaryRows(u.id)).toHaveLength(1);
  });

  it('leaves out users waiting for deletion (retention §7.2 step 5)', async () => {
    const u = await trackedUser('2027-01-10');
    await spend(u, '2027-01-30', 100);
    await h.db.update(users).set({ status: 'deletion_scheduled' }).where(eq(users.id, u.id));
    await at('2027-02-01', '00:05');
    expect(await creditSalaries(h.deps)).toEqual({ credited: 0, skipped: 0, notDue: 0 });
    expect(await closeCycles(h.deps)).toEqual({ closed: 0, alreadyClosed: 0, notTracked: 0 });
    expect(await salaryRows(u.id)).toHaveLength(0);
  });
});

describe('job cycle-close (engine-spec §5.3, §12.4, §13; plan §4 stage 9)', () => {
  /** Set up on salary day, then a small spend every 3 days: never stale, 11 expenses, Lifestyle in plan. */
  async function fullCycle() {
    const u = await trackedUser('2027-01-01');
    for (let d = '2027-01-01' as LocalDate; d <= '2027-01-31'; d = addDays(d, 3)) {
      await spend(u, d, 200);
    }
    return u;
  }

  it('closes once: D5 on the plan, the next plan opens with the Roll closing, summary stored', async () => {
    const u = await fullCycle();
    const userEntries = () =>
      h.db
        .select()
        .from(entries)
        .where(and(eq(entries.userId, u.id), ne(entries.type, 'salary')))
        .orderBy(asc(entries.id));
    const before = await userEntries();

    await at('2027-01-31', '23:59');
    expect(await closeCycles(h.deps)).toEqual({ closed: 0, alreadyClosed: 0, notTracked: 0 });

    await at('2027-02-01', '00:10', u);
    expect(await closeCycles(h.deps)).toEqual({ closed: 1, alreadyClosed: 0, notTracked: 0 });
    expect(await closeCycles(h.deps)).toEqual({ closed: 0, alreadyClosed: 1, notTracked: 0 });

    const plans = await h.db
      .select()
      .from(monthlyPlans)
      .where(eq(monthlyPlans.userId, u.id))
      .orderBy(asc(monthlyPlans.cycleStart));
    expect(plans.map((p) => [p.cycleStart, p.status])).toEqual([
      ['2027-01-01', 'closed'],
      ['2027-02-01', 'open'],
    ]);
    const [jan, feb] = plans as [(typeof plans)[0], (typeof plans)[0]];
    expect(jan.rollSpentPaise).toBe(0);
    expect(jan.rollExcessPaise).toBe(0);
    expect(jan.rollClosingPaise).toBe(jan.rollOpeningPaise + jan.rollContributionPaise);
    expect(feb.rollOpeningPaise).toBe(jan.rollClosingPaise);

    const sums = await h.db
      .select()
      .from(monthlySummaries)
      .where(eq(monthlySummaries.userId, u.id));
    expect(sums).toHaveLength(1);
    expect(sums[0]).toMatchObject({
      cycleStart: '2027-01-01',
      cycleEnd: '2027-01-31',
      spentPaise: rs(2_200),
      rollCarriedPaise: jan.rollClosingPaise,
      daysLogged: 11,
      noSpendDays: 0,
      theme: 'classic',
      lateEntriesUntil: '2027-02-07',
      updatedWithLateEntries: false,
    });
    expect(sums[0]!.moneyType).not.toBeNull();
    expect(sums[0]!.identityAfter).not.toBeNull();

    const latest = await h.db
      .select({ trigger: assessments.trigger })
      .from(assessments)
      .where(eq(assessments.userId, u.id))
      .orderBy(asc(assessments.createdAt));
    expect(latest.map((a) => a.trigger).filter((t) => t === 'cycle_close')).toHaveLength(1);

    const coins = await h.db
      .select({ reason: coinLedger.reason, ref: coinLedger.ref })
      .from(coinLedger)
      .where(eq(coinLedger.userId, u.id));
    expect(coins).toEqual(
      expect.arrayContaining([
        { reason: 'lifestyle_within_plan', ref: '2027-01-01' },
        { reason: 'balance_fresh', ref: '2027-01-01' },
      ]),
    );
    expect(coins.filter((c) => c.ref === '2027-01-01')).toHaveLength(2);

    // The salary step ran first; the jobs never touched what the user wrote (offline-sync §8).
    expect(await salaryRows(u.id)).toHaveLength(1);
    expect(await userEntries()).toEqual(before);

    // GET /cycles reads the stored span, and the money type history shows the closed cycle.
    const cycles = await u.as('GET', '/cycles');
    expect(cycles.body.cycles.slice(0, 2)).toMatchObject([
      { start: '2027-02-01', status: 'open' },
      { start: '2027-01-01', end: '2027-01-31', status: 'closed' },
    ]);
  });

  const cycleCoins = async (u: User) =>
    (
      await h.db
        .select({ reason: coinLedger.reason })
        .from(coinLedger)
        .where(and(eq(coinLedger.userId, u.id), eq(coinLedger.ref, '2027-01-01')))
    ).map((c) => c.reason);

  it('no lifestyle_within_plan when Lifestyle went over plan; the Roll covers what it can', async () => {
    const u = await fullCycle();
    await spend(u, '2027-01-15', 1_00_000, 'shopping');
    await at('2027-02-01', '00:10', u);
    expect(await closeCycles(h.deps)).toEqual({ closed: 1, alreadyClosed: 0, notTracked: 0 });
    expect(await cycleCoins(u)).toEqual(['balance_fresh']);
    const [jan] = await h.db
      .select()
      .from(monthlyPlans)
      .where(and(eq(monthlyPlans.userId, u.id), eq(monthlyPlans.cycleStart, '2027-01-01')));
    expect(jan!.status).toBe('closed');
    expect(jan!.rollSpentPaise).toBe(jan!.rollOpeningPaise + jan!.rollContributionPaise);
    expect(jan!.rollExcessPaise).toBeGreaterThan(0);
    expect(jan!.rollClosingPaise).toBe(0);
  });

  it('no balance_fresh when the balance went stale (8 days, nothing logged since it was set)', async () => {
    const u = await trackedUser('2027-01-01');
    await at('2027-02-01', '00:10', u);
    expect(await closeCycles(h.deps)).toEqual({ closed: 1, alreadyClosed: 0, notTracked: 0 });
    expect(await cycleCoins(u)).toEqual([]);
  });

  it('a user who joined mid-cycle gets a summary of the days tracked', async () => {
    const u = await trackedUser('2027-01-20');
    await spend(u, '2027-01-25', 500);
    await at('2027-02-01', '00:10', u);
    expect(await closeCycles(h.deps)).toEqual({ closed: 1, alreadyClosed: 0, notTracked: 0 });
    const [s] = await h.db.select().from(monthlySummaries).where(eq(monthlySummaries.userId, u.id));
    expect(s).toMatchObject({ cycleStart: '2027-01-01', spentPaise: rs(500), daysLogged: 1 });
  });
});
