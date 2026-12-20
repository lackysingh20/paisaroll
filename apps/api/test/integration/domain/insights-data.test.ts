import { getBucketYear, getCoins, getInsightsSummary } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { assertNoScoreNames, insertEntry, newUser, rs, setUpTracker, type User } from './helpers';

const h = useHarness();
const SALARY = { salaryPaise: rs(50_000) };

/** 10:00 IST on a date, the harness's time of day. */
async function goTo(date: string, ...users: User[]) {
  h.clock.set(`${date}T04:30:00.000Z`);
  for (const u of users) await u.renew();
}

const spend = (u: User, entryDate: string, rupees: number, category = 'food') =>
  insertEntry(h, u.id, {
    amountPaise: rs(rupees),
    entryDate,
    category: category as (typeof schema.category.enumValues)[number],
  });

async function summaryOf(u: User, cycle?: string) {
  const res = await u.as('GET', `/insights/summary${cycle ? `?cycle=${cycle}` : ''}`);
  expectContract(res, getInsightsSummary, 200);
  assertNoScoreNames(res.body);
  return res.body;
}

async function yearOf(u: User) {
  const res = await u.as('GET', '/insights/year');
  expectContract(res, getBucketYear, 200);
  assertNoScoreNames(res.body);
  return res.body;
}

async function coinsOf(u: User) {
  const res = await u.as('GET', '/coins');
  expectContract(res, getCoins, 200);
  return res.body;
}

describe('usual spend per category on GET /insights/summary (PRD §8.3; SH §12.6)', () => {
  it('null until 3 full cycles; then the 3-cycle average, to the same day while open; IDOR', async () => {
    const u = await newUser(h);
    const other = await newUser(h);
    await setUpTracker(u, { salaryDay: 6, ...SALARY }); // 6 Dec is a salary day: December is full
    await setUpTracker(other, { salaryDay: 6, ...SALARY });
    for (const [day, rupees] of [
      ['2026-12-06', 1_000],
      ['2026-12-20', 500],
      ['2027-01-06', 1_000],
      ['2027-01-20', 2_000],
      ['2027-02-06', 1_000],
      ['2027-02-20', 500],
      ['2027-03-06', 1_300],
      ['2027-03-20', 700],
    ] as const) {
      await spend(u, day, rupees);
    }
    await spend(u, '2027-01-07', 3_000, 'shopping');
    await spend(other, '2027-01-06', 9_999); // another user's spend never counts

    expect((await summaryOf(u)).usual).toBeNull(); // 6 Dec, nothing earlier

    await goTo('2027-03-06', u); // the 3rd salary day: the setup cycle isn't one of the 3 yet
    expect((await summaryOf(u)).usual).toBeNull();
    expect((await summaryOf(u, '2027-02-06')).usual).toBeNull(); // 2 full cycles before it

    await goTo('2027-04-06', u); // the 4th salary day, day 0 of the cycle
    expect((await summaryOf(u)).usual).toEqual([
      { category: 'food', usualPaise: rs(1_100) }, // (1,000 + 1,000 + 1,300) ÷ 3, day 0 only
    ]);

    await goTo('2027-04-10', u); // day 4: January's shopping on its day 1 is in
    expect((await summaryOf(u)).usual).toEqual([
      { category: 'food', usualPaise: rs(1_100) },
      { category: 'shopping', usualPaise: rs(1_000) },
    ]);

    // A closed cycle: whole cycles, December to February.
    expect((await summaryOf(u, '2027-03-06')).usual).toEqual([
      { category: 'food', usualPaise: rs(2_000) },
      { category: 'shopping', usualPaise: rs(1_000) },
    ]);
  });

  it('rounds half up to the paisa', async () => {
    const u = await newUser(h);
    await setUpTracker(u, { salaryDay: 6, ...SALARY });
    await insertEntry(h, u.id, { amountPaise: 100, entryDate: '2027-01-06', category: 'food' });
    await insertEntry(h, u.id, { amountPaise: 100, entryDate: '2027-02-06', category: 'food' });
    await insertEntry(h, u.id, { amountPaise: 101, entryDate: '2027-03-06', category: 'food' });
    await goTo('2027-04-20', u);
    // (100 + 100 + 101) ÷ 3 = 100.33 → 100
    expect((await summaryOf(u)).usual).toEqual([{ category: 'food', usualPaise: 100 }]);
  });
});

describe('GET /insights/year (P-Bucket Year view)', () => {
  it('needs the tracker', async () => {
    const u = await newUser(h);
    const res = await u.as('GET', '/insights/year');
    expectContract(res, getBucketYear, 404);
    expect(res.body.error.code).toBe('tracker_not_set_up');
  });

  it('only cycles since tracking started, oldest first, the open one last', async () => {
    const u = await newUser(h);
    await setUpTracker(u, SALARY); // 6 Dec, salary day 1
    await spend(u, '2026-12-10', 400);
    await spend(u, '2027-01-03', 250, 'shopping');
    await goTo('2027-01-10', u);
    const year = await yearOf(u);
    expect(year.cycles.map((c: { cycle: unknown; soFar: boolean }) => [c.cycle, c.soFar])).toEqual([
      [{ start: '2026-12-01', end: '2026-12-31' }, false],
      [{ start: '2027-01-01', end: '2027-01-31' }, true],
    ]);
    expect(year.cycles[0].buckets).toEqual([
      { bucket: 'home_bills', actualPaise: 0 },
      { bucket: 'daily_needs', actualPaise: rs(400) },
      { bucket: 'family', actualPaise: 0 },
      { bucket: 'loans_emis', actualPaise: 0 },
      { bucket: 'lifestyle', actualPaise: 0 },
    ]);
    expect(year.cycles[1].buckets).toContainEqual({ bucket: 'lifestyle', actualPaise: rs(250) });
    expect(year.cycles[1].buckets).toContainEqual({ bucket: 'daily_needs', actualPaise: 0 });
  });

  it('the last 12 cycles at most; each user sees only their own (IDOR)', async () => {
    const u = await newUser(h);
    const other = await newUser(h);
    await setUpTracker(u, SALARY);
    await setUpTracker(other, SALARY);
    await spend(u, '2026-12-10', 50); // 15 cycles back by Feb 2028: left out
    await spend(u, '2027-03-02', 10_000, 'rent');
    await spend(u, '2027-03-05', 100);
    await spend(u, '2028-02-09', 500, 'shopping');
    await spend(other, '2027-03-02', 7_777, 'rent');

    await goTo('2028-02-10', u);
    const year = await yearOf(u);
    expect(year.cycles).toHaveLength(12);
    expect(year.cycles[0].cycle).toEqual({ start: '2027-03-01', end: '2027-03-31' });
    expect(year.cycles[11]).toMatchObject({
      cycle: { start: '2028-02-01', end: '2028-02-29' },
      soFar: true,
    });
    expect(year.cycles[0].buckets).toEqual([
      { bucket: 'home_bills', actualPaise: rs(10_000) },
      { bucket: 'daily_needs', actualPaise: rs(100) },
      { bucket: 'family', actualPaise: 0 },
      { bucket: 'loans_emis', actualPaise: 0 },
      { bucket: 'lifestyle', actualPaise: 0 },
    ]);
    expect(year.cycles[11].buckets).toContainEqual({ bucket: 'lifestyle', actualPaise: rs(500) });
    for (const c of year.cycles.slice(1, 11))
      for (const b of c.buckets) expect(b.actualPaise).toBe(0);
  });
});

describe('pending coins on GET /coins (PRD §9.2, §9.8)', () => {
  async function referral(
    referrerId: string,
    status: (typeof schema.referralStatus.enumValues)[number],
  ) {
    const friend = await newUser(h);
    await h.db
      .insert(schema.referrals)
      .values({ referrerId, friendId: friend.id, attribution: 'typed', status });
  }

  it('100 for each referral held for review, never in the balance; only the caller’s', async () => {
    const u = await newUser(h);
    const other = await newUser(h);
    expect(await coinsOf(u)).not.toHaveProperty('pendingCoins'); // none pending: left out

    await referral(u.id, 'pending_review');
    await referral(u.id, 'pending_review');
    await referral(u.id, 'joined'); // the friend hasn't finished setup: nothing earned yet
    await referral(u.id, 'rejected');
    await referral(u.id, 'approved'); // approved past the month's cap: never paid
    await referral(other.id, 'pending_review');

    expect(await coinsOf(u)).toMatchObject({ balance: 0, pendingCoins: 200 });
    expect(await coinsOf(other)).toMatchObject({ balance: 0, pendingCoins: 100 });
  });
});
