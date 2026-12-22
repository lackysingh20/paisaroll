import { getMonthlyRead } from '@paisaroll/contracts';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { newUser, setUpTracker, takeQuiz, type User } from './helpers';

// `coveredDays` on GET /insights/monthly-read: only when the tracker started after the cycle did.
// The tracker's salary day is the 1st, so January 2027 is a 31-day cycle.
const h = useHarness();

async function startedOn(date: string) {
  h.clock.set(`${date}T04:30:00.000Z`);
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  return u;
}

async function readOf(u: User, cycle: string, on: string, at = '04:30') {
  h.clock.set(`${on}T${at}:00.000Z`);
  await u.renew();
  const res = await u.as('GET', `/insights/monthly-read?cycle=${cycle}`);
  expectContract(res, getMonthlyRead, 200);
  return res.body;
}

describe('coveredDays (GET /insights/monthly-read)', () => {
  it('is absent for a full cycle: tracked from its first day, or a later cycle', async () => {
    const full = await startedOn('2027-01-01');
    expect(await readOf(full, '2027-01-01', '2027-02-02')).not.toHaveProperty('coveredDays');
    const later = await startedOn('2027-01-20');
    expect(await readOf(later, '2027-02-01', '2027-03-02')).not.toHaveProperty('coveredDays');
  });

  it("counts a short first cycle from the tracker's start to the cycle's end, both included", async () => {
    const u = await startedOn('2027-01-20');
    expect((await readOf(u, '2027-01-01', '2027-02-02')).coveredDays).toBe(12);
    const missedOne = await startedOn('2027-01-02');
    expect((await readOf(missedOne, '2027-01-01', '2027-02-02')).coveredDays).toBe(30);
  });

  it("is 1 when the tracker started on the cycle's last day", async () => {
    const u = await startedOn('2027-01-31');
    expect((await readOf(u, '2027-01-01', '2027-02-02')).coveredDays).toBe(1);
  });

  it('counts an open cycle only up to today', async () => {
    const u = await startedOn('2027-01-02');
    expect((await readOf(u, '2027-01-01', '2027-01-02', '10:30')).coveredDays).toBe(1);
    expect((await readOf(u, '2027-01-01', '2027-01-05')).coveredDays).toBe(4);
    expect((await readOf(u, '2027-01-01', '2027-01-31')).coveredDays).toBe(30);
  });

  it('takes today in IST, not UTC, for an open cycle', async () => {
    const u = await startedOn('2027-01-02');
    // 18:29Z is 23:59 IST on the 5th; 18:30Z is midnight IST on the 6th.
    expect((await readOf(u, '2027-01-01', '2027-01-05', '18:29')).coveredDays).toBe(4);
    expect((await readOf(u, '2027-01-01', '2027-01-05', '18:30')).coveredDays).toBe(5);
  });

  it('stays absent for an open cycle tracked from its first day', async () => {
    const u = await startedOn('2027-01-01');
    expect(await readOf(u, '2027-01-01', '2027-01-05')).not.toHaveProperty('coveredDays');
  });
});
