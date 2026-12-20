import { pushEntries } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { creditSalaries } from '../../../src/modules/cycle-close';
import { expectContract, useHarness } from '../../support/harness';
import { ev, expense, newUser, push, rs, setUpTracker, takeQuiz, type User } from './helpers';

// Engine-spec §11.7 rule 5, last bullet (PROPOSED (engine) G27): a salary credit skipped at 00:05
// (§11.3 rule 2) is checked again when an expense whose logged day falls in the 5 days before
// salary day arrives late (logged day per Sync doc §9).
const h = useHarness();
const { entries, trackerProfiles } = schema;

const ist = (date: string, time: string) => new Date(`${date}T${time}:00.000+05:30`);

async function at(date: string, time: string, u: User) {
  h.clock.set(ist(date, time).toISOString());
  await u.renew();
}

const salaryRows = (u: User) =>
  h.db
    .select()
    .from(entries)
    .where(and(eq(entries.userId, u.id), eq(entries.type, 'salary')));
const outdatedReason = async (u: User) =>
  (await h.db.select().from(trackerProfiles).where(eq(trackerProfiles.userId, u.id)))[0]!
    .outdatedReason;

/** Salary day 1, balance ₹40,000 set on 10 Jan, nothing logged before 1 Feb: the credit is skipped. */
async function skippedOnFeb1() {
  h.clock.set(ist('2027-01-10', '10:00').toISOString());
  const u = await newUser(h);
  await takeQuiz(u);
  expect((await setUpTracker(u, { salaryDay: 1, balancePaise: rs(40_000) })).status).toBe(200);
  await at('2027-02-01', '00:05', u);
  expect(await creditSalaries(h.deps)).toMatchObject({ skipped: 1 });
  expect(await outdatedReason(u)).toBe('salary_not_credited');
  return u;
}

/** An expense saved offline on the phone at `saved`, synced now. */
const offlineSpend = (savedOn: string, rupees: number) =>
  ev.create(h, expense(h, rs(rupees), { entryDate: savedOn }), undefined, ist(savedOn, '20:00'));

describe('a skipped salary credit is checked again for a late expense (§11.7 rule 5)', () => {
  it('credits the salary when an expense logged in the 5 days before arrives late', async () => {
    const u = await skippedOnFeb1();
    await at('2027-02-01', '09:00', u);

    // Saved on 30 Jan at 20:00 with no signal; reaches the server 37 hours later.
    const res = await push(h, u, [offlineSpend('2027-01-30', 300)]);
    expectContract(res, pushEntries, 200);
    expect(res.body.results[0].status).toBe('applied');

    expect(await salaryRows(u)).toEqual([
      expect.objectContaining({
        amountPaise: rs(50_000),
        entryDate: '2027-02-01',
        source: 'system',
        deleted: false,
      }),
    ]);
    expect(await outdatedReason(u)).toBeNull();
    const summary = await u.as('GET', '/tracker/summary');
    expect(summary.body).toMatchObject({ balancePaise: rs(89_700), outdated: null });
  });

  it('credits it once, however many late expenses arrive, and the 00:05 job re-run adds nothing', async () => {
    const u = await skippedOnFeb1();
    await at('2027-02-01', '09:00', u);
    await push(h, u, [offlineSpend('2027-01-30', 300)]);
    await push(h, u, [offlineSpend('2027-01-31', 200)]);
    await at('2027-02-01', '09:05', u);
    expect(await creditSalaries(h.deps)).toMatchObject({ credited: 1 });
    expect(await salaryRows(u)).toHaveLength(1);
  });

  it('stays skipped when the late expense was logged outside the 5 days (arrived over 48 hours after it was saved)', async () => {
    const u = await skippedOnFeb1();
    await at('2027-02-02', '10:00', u);

    // Saved on 30 Jan, received 2 Feb: the logged day is the day it arrived (Sync doc §9).
    const res = await push(h, u, [offlineSpend('2027-01-30', 300)]);
    expect(res.body.results[0].status).toBe('applied');

    expect(await salaryRows(u)).toEqual([]);
    expect(await outdatedReason(u)).toBe('salary_not_credited');
    const summary = await u.as('GET', '/tracker/summary');
    expect(summary.body).toMatchObject({ outdated: 'salary_not_credited' });
  });

  it('a late expense for a user whose credit was not skipped changes nothing', async () => {
    h.clock.set(ist('2027-01-10', '10:00').toISOString());
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u, { salaryDay: 1, balancePaise: rs(40_000) });
    await at('2027-01-29', '10:00', u);
    await push(h, u, [ev.create(h, expense(h, rs(100)))]);
    await at('2027-02-01', '00:05', u);
    expect(await creditSalaries(h.deps)).toMatchObject({ credited: 1 });

    await at('2027-02-01', '09:00', u);
    await push(h, u, [offlineSpend('2027-01-30', 300)]);
    expect(await salaryRows(u)).toHaveLength(1);
    expect(await outdatedReason(u)).toBeNull();
  });
});
