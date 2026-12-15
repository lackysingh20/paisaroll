import { pushEntries } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { closeAllStreaks } from '../../../src/modules/streaks';
import { expectContract, useHarness } from '../../support/harness';
import { ev, expense, newUser, push, rs, setUpTracker, takeQuiz, type User } from './helpers';

const h = useHarness();
const DAY = 86_400_000;

const ist = (date: string, time: string) =>
  new Date(Date.parse(`${date}T${time}:00.000+05:30`)).toISOString();

async function at(date: string, time: string, ...us: User[]) {
  h.clock.set(ist(date, time));
  for (const u of us) await u.renew();
}

async function logToday(u: User) {
  const res = await push(h, u, [ev.create(h, expense(h, rs(100)))]);
  expectContract(res, pushEntries, 200);
}

/** Set up on Monday 4 January 2027, then log `days` days in a row from that day, at 10:00 IST. */
async function logged(days: number) {
  await at('2027-01-04', '10:00');
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u, { salaryDay: 1 });
  for (let i = 0; i < days; i += 1) {
    if (i > 0) {
      h.clock.advance(DAY);
      await u.renew();
    }
    await logToday(u);
  }
  return u;
}

const streakRow = async (u: User) =>
  (await h.db.select().from(schema.streaks).where(eq(schema.streaks.userId, u.id)))[0];
const weekly = async (u: User) =>
  (await h.db.select().from(schema.coinLedger).where(eq(schema.coinLedger.userId, u.id))).filter(
    (r) => r.reason === 'streak_week',
  );

describe('job coins (01:00 IST; engine-spec §12.2)', () => {
  it('pays the weekly coins for a user who logged 7 days and did not open the app since', async () => {
    const u = await logged(7); // 4–10 January; the 10th is not closed yet
    await at('2027-01-10', '23:59');
    await closeAllStreaks(h.deps);
    expect(await weekly(u)).toHaveLength(0);

    await at('2027-01-11', '00:00');
    expect(await closeAllStreaks(h.deps)).toEqual({ users: 1 });
    await at('2027-01-11', '01:00');
    await closeAllStreaks(h.deps);
    expect(await weekly(u)).toHaveLength(1);
    expect(await streakRow(u)).toMatchObject({ current: 7, best: 7, lastClosedDay: '2027-01-10' });
  });

  it('uses a held freeze for a missed day without the app being opened', async () => {
    const u = await logged(3); // 4–6 January
    const buy = await u.as('POST', '/streak/freezes', undefined, {
      'Idempotency-Key': crypto.randomUUID(),
    });
    expect(buy.status).toBe(200);
    // Nothing logged on the 7th; the job runs at 01:00 on the 8th, twice.
    await at('2027-01-08', '01:00');
    await closeAllStreaks(h.deps);
    await closeAllStreaks(h.deps);
    expect(await streakRow(u)).toMatchObject({ current: 3, lastClosedDay: '2027-01-07' });
    const freezes = await h.db
      .select()
      .from(schema.streakFreezes)
      .where(eq(schema.streakFreezes.userId, u.id));
    expect(freezes.map((f) => f.usedForDay)).toEqual(['2027-01-07']);
  });

  it('leaves out users waiting for deletion (retention §7.2 step 5)', async () => {
    const u = await logged(2);
    await h.db
      .update(schema.users)
      .set({ status: 'deletion_scheduled' })
      .where(eq(schema.users.id, u.id));
    const before = await streakRow(u);
    await at('2027-01-09', '01:00');
    expect(await closeAllStreaks(h.deps)).toEqual({ users: 0 });
    expect(await streakRow(u)).toEqual(before);
  });
});
