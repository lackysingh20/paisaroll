import { completeCheckin, getCurrentCheckin, pushEntries } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { generateCheckins } from '../../../src/modules/checkins';
import { expectContract, useHarness } from '../../support/harness';
import { ev, expense, newUser, push, rs, setUpTracker, takeQuiz, type User } from './helpers';

const h = useHarness();
const DAY = 86_400_000;

/** An IST wall-clock time on a date, as the FakeClock's UTC instant. */
const ist = (date: string, time: string) =>
  new Date(Date.parse(`${date}T${time}:00.000+05:30`)).toISOString();

async function at(date: string, time: string, ...us: User[]) {
  h.clock.set(ist(date, time));
  for (const u of us) await u.renew();
}

async function logToday(u: User, rupees = 100) {
  const res = await push(h, u, [ev.create(h, expense(h, rs(rupees)))]);
  expectContract(res, pushEntries, 200);
}

/** Set up on Monday 4 January 2027 and log a spend every day to Sunday the 10th: a 7-day streak. */
async function weekStreak() {
  await at('2027-01-04', '10:00');
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u, { salaryDay: 1 });
  for (let i = 0; i < 6; i += 1) {
    await logToday(u);
    h.clock.advance(DAY);
    await u.renew();
  }
  await logToday(u); // Sunday 10 January, 10:00 IST
  return u;
}

async function current(u: User) {
  const res = await u.as('GET', '/checkins/current');
  expectContract(res, getCurrentCheckin, 200);
  return res.body.checkin as {
    id: string;
    weekEnding: string;
    availableUntil: string;
    first: boolean;
    completedAt: string | null;
    cards: { kind: string; [k: string]: unknown }[];
  } | null;
}

describe('weekly check-in (PRD §9.6)', () => {
  it('none before a 7-day streak; the first comes at 7 and lasts until next Sunday 7 pm', async () => {
    await at('2027-01-04', '10:00');
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u, { salaryDay: 1 });
    await logToday(u);
    expect(await current(u)).toBeNull();

    const v = await weekStreak();
    const c = await current(v);
    expect(c).toMatchObject({
      weekEnding: '2027-01-10',
      first: true,
      completedAt: null,
      availableUntil: ist('2027-01-17', '19:00'),
    });
    expect(c!.cards.map((k) => k.kind)).toEqual(
      expect.arrayContaining(['your_week', 'spending', 'coming_up']),
    );
    expect(c!.cards.find((k) => k.kind === 'your_week')).toEqual({
      kind: 'your_week',
      daysLogged: 7,
      streak: 7,
    });
    expect(c!.cards.find((k) => k.kind === 'spending')).toMatchObject({
      spentThisWeekPaise: rs(700),
    });
    expect(c!.cards.find((k) => k.kind === 'coming_up')).toEqual({
      kind: 'coming_up',
      bills: [],
      daysToSalary: 22,
    });
    // Reading again makes nothing new.
    expect((await current(v))!.id).toBe(c!.id);
    const rows = await h.db
      .select()
      .from(schema.weeklyCheckins)
      .where(eq(schema.weeklyCheckins.userId, v.id));
    expect(rows).toHaveLength(1);
  });

  it('carries the week day by day and Lifestyle planned, for the check-in pictures (CI1)', async () => {
    const u = await weekStreak();
    const c = (await current(u)) as unknown as {
      weekDays: { date: string; state: string }[];
      cards: { kind: string; [k: string]: unknown }[];
    };
    expect(c.weekDays).toEqual(
      ['04', '05', '06', '07', '08', '09', '10'].map((d) => ({
        date: `2027-01-${d}`,
        state: 'logged',
      })),
    );
    const plan = await u.as('GET', '/plan/current');
    const { planned, roll } = plan.body as {
      planned: { lifestylePaise: number };
      roll: { openingPaise: number; contributionPaise: number };
    };
    const spending = c.cards.find((k) => k.kind === 'spending')!;
    expect(spending.lifestylePlannedPaise).toBe(
      planned.lifestylePaise + roll.openingPaise + roll.contributionPaise,
    );
    expect(spending.lifestylePlannedPaise).toBeGreaterThanOrEqual(
      spending.lifestyleLeftPaise as number,
    );
  });

  it('a later week: a no-spend mark counts as logged, days with nothing are "none"', async () => {
    const u = await weekStreak();
    await current(u); // the first check-in, so the job makes the next
    await at('2027-01-11', '10:00', u);
    await logToday(u);
    await at('2027-01-12', '10:00', u);
    expectContract(await push(h, u, [ev.noSpend(h)]), pushEntries, 200);
    await at('2027-01-17', '10:00', u);
    await logToday(u);
    await at('2027-01-17', '19:00', u);
    await generateCheckins(h.deps);
    const c = (await current(u)) as unknown as {
      weekEnding: string;
      weekDays: { date: string; state: string }[];
      cards: { kind: string; [k: string]: unknown }[];
    };
    expect(c.weekEnding).toBe('2027-01-17');
    expect(c.weekDays.map((d) => [d.date.slice(-2), d.state])).toEqual([
      ['11', 'logged'],
      ['12', 'logged'],
      ['13', 'none'],
      ['14', 'none'],
      ['15', 'none'],
      ['16', 'none'],
      ['17', 'logged'],
    ]);
    // The strip and "You logged N days" always agree.
    expect(c.cards.find((k) => k.kind === 'your_week')).toMatchObject({ daysLogged: 3 });
  });

  it('shows a bill due before salary in "Coming up"', async () => {
    const u = await weekStreak();
    const bill = await u.as('POST', '/bills', {
      name: 'Rent',
      amountPaise: rs(15_000),
      category: 'rent',
      dueDay: 20,
      repeatsMonthly: true,
    });
    expect(bill.status).toBe(201);
    const c = await current(u);
    expect(c!.cards.find((k) => k.kind === 'coming_up')).toMatchObject({
      bills: [{ name: 'Rent', amountPaise: rs(15_000), dueDate: '2027-01-20' }],
    });
  });

  it('Done pays 10 coins once; again is 409; another user gets 404 (IDOR)', async () => {
    const u = await weekStreak();
    const c = await current(u);
    const other = await newUser(h);
    expect((await other.as('POST', `/checkins/${c!.id}/complete`)).status).toBe(404);

    const done = await u.as('POST', `/checkins/${c!.id}/complete`);
    expectContract(done, completeCheckin, 200);
    expect(done.body.coinsAwarded).toBe(10);
    const again = await u.as('POST', `/checkins/${c!.id}/complete`);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('checkin_already_completed');
    expect((await current(u))!.completedAt).not.toBeNull();
    const ledger = await h.db
      .select()
      .from(schema.coinLedger)
      .where(eq(schema.coinLedger.userId, u.id));
    expect(ledger.filter((r) => r.reason === 'weekly_checkin')).toHaveLength(1);
  });

  it('job weekly-checkin: Sundays at 7 pm only, once per week, only after the first', async () => {
    const u = await weekStreak();
    const first = await current(u);
    await at('2027-01-04', '10:00');
    const never = await newUser(h);
    await takeQuiz(never);
    await setUpTracker(never, { salaryDay: 1 });

    // The first check-in's own Sunday: nothing new, the first stays.
    await at('2027-01-10', '19:00', u);
    expect(await generateCheckins(h.deps)).toEqual({ created: 0, skipped: 2 });
    expect((await current(u))!.id).toBe(first!.id);

    // A Monday run does nothing.
    await at('2027-01-11', '19:00', u);
    expect(await generateCheckins(h.deps)).toEqual({ created: 0, skipped: 0 });

    // Next Sunday 7 pm: a new one replaces the first; a second run adds nothing.
    await at('2027-01-17', '19:00', u, never);
    expect(await generateCheckins(h.deps)).toEqual({ created: 1, skipped: 1 });
    expect(await generateCheckins(h.deps)).toEqual({ created: 0, skipped: 2 });
    const next = await current(u);
    expect(next).toMatchObject({
      weekEnding: '2027-01-17',
      first: false,
      availableUntil: ist('2027-01-24', '19:00'),
    });
    expect(await current(never)).toBeNull();
  });

  it('leaves out users waiting for deletion (retention §7.2 step 5)', async () => {
    const u = await weekStreak();
    await current(u);
    await h.db
      .update(schema.users)
      .set({ status: 'deletion_scheduled' })
      .where(eq(schema.users.id, u.id));
    await at('2027-01-17', '19:00');
    expect(await generateCheckins(h.deps)).toEqual({ created: 0, skipped: 0 });
  });
});
