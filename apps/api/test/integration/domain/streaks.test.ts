import { getStreak, listCoinHistory, pushEntries } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { ev, expense, newUser, push, rs, setUpTracker, takeQuiz, type User } from './helpers';

const h = useHarness();
const DAY = 86_400_000;

async function trackedUser() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  return u;
}

async function pushOk(u: User, events: unknown[]) {
  const res = await push(h, u, events);
  expectContract(res, pushEntries, 200);
  return res.body;
}

async function streakOf(u: User) {
  const res = await u.as('GET', '/streak');
  expectContract(res, getStreak, 200);
  return res.body;
}

async function nextDay(u: User, days = 1) {
  h.clock.advance(days * DAY);
  await u.renew();
}

const ledger = (userId: string) =>
  h.db.select().from(schema.coinLedger).where(eq(schema.coinLedger.userId, userId));

const weeklyCoins = async (u: User) =>
  (await ledger(u.id)).filter((r) => r.reason === 'streak_week');

/** One entry pushed each day at 10:00 IST for `n` days; ends at 10:00 IST on the next day. */
async function logDays(u: User, n: number) {
  for (let i = 0; i < n; i += 1) {
    await pushOk(u, [ev.create(h, expense(h, rs(10)))]);
    await nextDay(u);
  }
}

/** An expense saved on the phone at `iso` (device clock right), sent later. */
function savedOffline(iso: string, entryDate?: string) {
  const at = new Date(iso);
  const day = entryDate ?? new Date(at.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  return ev.create(h, expense(h, rs(50), { entryDate: day }), randomUUID(), at);
}

/** A freeze bought now with coins (the purchase route is M2). */
async function giveFreeze(u: User) {
  const [spend] = await h.db
    .insert(schema.coinLedger)
    .values({
      userId: u.id,
      type: 'spend',
      reason: 'streak_freeze',
      coins: -50,
      on: '2026-12-12',
      createdAt: h.clock.now(),
    })
    .returning();
  const [freeze] = await h.db
    .insert(schema.streakFreezes)
    .values({ userId: u.id, coinEntryId: spend!.id, purchasedAt: h.clock.now() })
    .returning();
  return freeze!.id;
}

describe('streak (D6; engine-spec §12.2)', () => {
  it("counts today once it's logged; a backdated entry never repairs a missed day (scenario 11)", async () => {
    const u = await trackedUser(); // 6 Dec
    const first = await pushOk(u, [ev.create(h, expense(h, rs(100)))]);
    expect(first.authoritative.streak).toEqual({
      current: 1,
      best: 1,
      freezesHeld: 0,
      todayLogged: true,
      lastLoggedDay: '2026-12-06',
    });

    await nextDay(u, 2); // 8 Dec; nothing was logged on 7 Dec
    const late = await pushOk(u, [ev.create(h, expense(h, rs(100), { entryDate: '2026-12-07' }))]);
    expect(late.authoritative.streak).toMatchObject({
      current: 1,
      best: 1,
      todayLogged: true,
      lastLoggedDay: '2026-12-08',
    });
    const days = await h.db
      .select({ day: schema.streakDays.day, outcome: schema.streakDays.outcome })
      .from(schema.streakDays)
      .where(eq(schema.streakDays.userId, u.id))
      .orderBy(schema.streakDays.day);
    expect(days).toEqual([
      { day: '2026-12-06', outcome: 'logged' },
      { day: '2026-12-07', outcome: 'missed' },
    ]);
  });

  // engine-spec §17.8 S-9: start 6, day 7 closes broken, its offline entry syncs next morning.
  // Conflict-log 107 J4: marking a bill paid counts toward that day's streak (statement imports
  // still don't; they are server-made from one upload).
  it('marking a bill paid logs the day for the streak', async () => {
    const u = await trackedUser(); // 6 Dec
    expect(await streakOf(u)).toMatchObject({ todayLogged: false });
    const bill = await u.as('POST', '/bills', {
      name: 'Rent',
      amountPaise: rs(15_000),
      dueDay: 6,
      category: 'rent',
    });
    expect(bill.status).toBe(201);
    const paid = await u.as(
      'POST',
      `/bills/${bill.body.id}/paid`,
      { paidOn: '2026-12-06' },
      { 'idempotency-key': randomUUID() },
    );
    expect(paid.status).toBe(200);
    expect(await streakOf(u)).toMatchObject({ current: 1, todayLogged: true });
  });

  it('S-9: closes a broken day again when its entry arrives next morning; weekly coins due', async () => {
    const u = await trackedUser();
    await logDays(u, 6); // 6–11 Dec; now 10:00 IST on 12 Dec (day 7)
    const offline = savedOffline('2026-12-12T16:30:00.000Z'); // 22:00 IST on day 7
    h.clock.set('2026-12-12T19:30:00.000Z'); // 01:00 IST on 13 Dec: nothing synced
    await u.renew();
    expect(await streakOf(u)).toMatchObject({ current: 0, best: 6 });

    h.clock.set('2026-12-13T03:30:00.000Z'); // 09:00 IST
    await u.renew();
    const res = await pushOk(u, [offline]);
    expect(res.authoritative.streak).toEqual({
      current: 7,
      best: 7,
      freezesHeld: 0,
      todayLogged: false,
      lastLoggedDay: '2026-12-12',
    });
    expect(await weeklyCoins(u)).toEqual([
      expect.objectContaining({ coins: 20, on: '2026-12-12' }),
    ]);
  });

  // S-10: start 6 with a freeze, day 7 closes frozen; the late entry returns the freeze.
  it('S-10: uses a held freeze on a missed day and returns it when that day arrives late', async () => {
    const u = await trackedUser();
    await logDays(u, 6);
    const freezeId = await giveFreeze(u); // bought on day 7, before it ended
    const offline = savedOffline('2026-12-12T15:30:00.000Z'); // 21:00 IST on day 7
    h.clock.set('2026-12-12T19:30:00.000Z');
    await u.renew();
    expect(await streakOf(u)).toMatchObject({ current: 6, freezesHeld: 0 });

    h.clock.set('2026-12-13T04:30:00.000Z'); // 10:00 IST on 13 Dec
    await u.renew();
    const res = await pushOk(u, [offline]);
    expect(res.authoritative.streak).toMatchObject({ current: 7, freezesHeld: 1 });
    const [after] = await h.db
      .select()
      .from(schema.streakFreezes)
      .where(eq(schema.streakFreezes.id, freezeId));
    expect(after!.usedForDay).toBeNull();
    expect(after!.returnedAt).not.toBeNull();
    expect(await weeklyCoins(u)).toHaveLength(1);
  });

  it('S-11: a save at 23:59:59 IST counts for that day, one at 00:00:00 IST for the next', async () => {
    const u = await trackedUser();
    const before = savedOffline('2026-12-06T18:29:59.000Z', '2026-12-06');
    const after = savedOffline('2026-12-06T18:30:00.000Z', '2026-12-06');
    h.clock.set('2026-12-07T04:30:00.000Z');
    await u.renew();
    const res = await pushOk(u, [before, after]);
    expect(res.authoritative.streak).toMatchObject({ current: 2, todayLogged: true });
    const days = await h.db
      .select({ day: schema.streakDays.day })
      .from(schema.streakDays)
      .where(eq(schema.streakDays.userId, u.id));
    expect(days).toEqual([{ day: '2026-12-06' }]);
  });

  it('pays the weekly coins once on every 7th streak day (SH §13.3)', async () => {
    const u = await trackedUser();
    await logDays(u, 7);
    expect(await streakOf(u)).toMatchObject({ current: 7, best: 7, todayLogged: false });
    await streakOf(u);
    expect(await weeklyCoins(u)).toEqual([
      expect.objectContaining({ coins: 20, on: '2026-12-12' }),
    ]);
  });
});

describe('"No spend today" (CL 33; engine-spec §12.3)', () => {
  it('counts as the day, pays 5 coins once, and refuses repeats, other days and spent days', async () => {
    const u = await trackedUser();
    const tap = ev.noSpend(h);
    const res = await pushOk(u, [tap]);
    expect(res.results[0]).toMatchObject({ status: 'applied', entity: { id: tap.entityId } });
    expect(res.authoritative.streak).toMatchObject({ current: 1, todayLogged: true });
    expect(res.authoritative.coins.balance).toBe(55); // 50 for setup + 5

    const more = await pushOk(u, [ev.noSpend(h), ev.noSpend(h, '2026-12-05')]);
    expect(more.results.map((r: { code: string }) => r.code)).toEqual([
      'already_marked',
      'not_today',
    ]);

    const spender = await trackedUser();
    const spent = await pushOk(spender, [ev.create(h, expense(h, rs(10))), ev.noSpend(h)]);
    expect(spent.results[1]).toMatchObject({ status: 'rejected', code: 'day_has_entries' });
  });

  it('takes back the coins when a spend is saved later for that day; the streak day stays (rule 4)', async () => {
    const u = await trackedUser();
    await pushOk(u, [ev.noSpend(h)]);
    const res = await pushOk(u, [ev.create(h, expense(h, rs(40)))]);
    expect(res.authoritative.coins.balance).toBe(50);
    expect(res.authoritative.streak).toMatchObject({ current: 1, todayLogged: true });
    const rows = await ledger(u.id);
    const earned = rows.find((r) => r.reason === 'no_spend_day')!;
    expect(rows.filter((r) => r.type === 'reverse')).toEqual([
      expect.objectContaining({ coins: -5, reversesId: earned.id, detail: 'no_spend_cleared' }),
    ]);
    const history = await u.as('GET', '/coins/history');
    expectContract(history, listCoinHistory, 200);
    expect(history.body.entries[0]).toMatchObject({ coins: -5, detail: 'no_spend_cleared' });
    const [mark] = await h.db
      .select()
      .from(schema.noSpendDays)
      .where(and(eq(schema.noSpendDays.userId, u.id), eq(schema.noSpendDays.day, '2026-12-06')));
    expect(mark!.cancelledAt).not.toBeNull();

    // A second spend that day takes nothing more.
    await pushOk(u, [ev.create(h, expense(h, rs(40)))]);
    expect((await ledger(u.id)).filter((r) => r.type === 'reverse')).toHaveLength(1);
  });

  it('a late entry dated on a marked day in the cycle just closed also takes the coins back (CL 63)', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u, { salaryDay: 7 }); // the cycle 7 Nov–6 Dec closes at the start of 7 Dec
    await pushOk(u, [ev.noSpend(h)]); // 6 Dec
    await nextDay(u);
    const res = await pushOk(u, [ev.create(h, expense(h, rs(40), { entryDate: '2026-12-06' }))]);
    expect(res.results[0]).toMatchObject({ status: 'applied' });
    expect(res.authoritative.coins.balance).toBe(50);
    // 6 Dec stays a streak day (the tap); 7 Dec is logged by this entry.
    expect(res.authoritative.streak).toMatchObject({ current: 2, todayLogged: true });
  });

  it('takes back only the no-spend coins still unspent; the balance never goes below zero (CL 34)', async () => {
    const u = await trackedUser();
    await pushOk(u, [ev.noSpend(h)]); // 50 for setup + 5
    await h.db.insert(schema.coinLedger).values({
      userId: u.id,
      type: 'spend',
      reason: 'wrap_theme',
      coins: -53, // the oldest lot first: all 50 setup coins and 3 of the 5
      on: '2026-12-06',
      createdAt: new Date(h.clock.now().getTime() + 60_000),
    });
    const res = await pushOk(u, [ev.create(h, expense(h, rs(40)))]);
    expect(res.authoritative.coins.balance).toBe(0);
    expect((await ledger(u.id)).filter((r) => r.type === 'reverse')).toEqual([
      expect.objectContaining({ coins: -2 }),
    ]);
  });
});

describe('the last 7 days on GET /streak (Q37)', () => {
  const states = (body: { days: { state: string }[] }) => body.days.map((d) => d.state);

  it('mixes logged, frozen, none and today, oldest first, for the 7 IST days to today', async () => {
    const u = await trackedUser(); // 6 Dec
    await logDays(u, 2); // 6 and 7 Dec; now 8 Dec
    await giveFreeze(u);
    await nextDay(u, 2); // 8 Dec frozen, 9 Dec missed; now 10 Dec
    await pushOk(u, [ev.noSpend(h)]); // a "No spend today" mark is a logged day
    await nextDay(u); // 11 Dec, nothing logged yet
    expect((await streakOf(u)).days).toEqual([
      { date: '2026-12-05', state: 'none' },
      { date: '2026-12-06', state: 'logged' },
      { date: '2026-12-07', state: 'logged' },
      { date: '2026-12-08', state: 'frozen' },
      { date: '2026-12-09', state: 'none' },
      { date: '2026-12-10', state: 'logged' },
      { date: '2026-12-11', state: 'today' },
    ]);
  });

  it('a new user: days before the account are none; today turns logged once it is', async () => {
    const u = await trackedUser();
    const before = await streakOf(u);
    expect(before.days[0].date).toBe('2026-11-30');
    expect(states(before)).toEqual(['none', 'none', 'none', 'none', 'none', 'none', 'today']);
    await pushOk(u, [ev.create(h, expense(h, rs(10)))]);
    expect((await streakOf(u)).days.at(-1)).toEqual({ date: '2026-12-06', state: 'logged' });
  });

  it('a frozen day turns logged when its entry arrives late, and the day turns at IST midnight', async () => {
    const u = await trackedUser();
    await logDays(u, 1); // 6 Dec; now 7 Dec
    await giveFreeze(u);
    const offline = savedOffline('2026-12-07T15:30:00.000Z'); // 21:00 IST on 7 Dec
    h.clock.set('2026-12-07T18:20:00.000Z');
    await u.renew(); // signing in moves the clock on
    h.clock.set('2026-12-07T18:29:59.000Z'); // 23:59:59 IST
    expect((await streakOf(u)).days.at(-1)).toEqual({ date: '2026-12-07', state: 'today' });
    h.clock.set('2026-12-07T18:30:00.000Z'); // 00:00 IST on 8 Dec
    expect((await streakOf(u)).days.slice(-2)).toEqual([
      { date: '2026-12-07', state: 'frozen' },
      { date: '2026-12-08', state: 'today' },
    ]);
    await pushOk(u, [offline]);
    expect((await streakOf(u)).days.at(-2)).toEqual({ date: '2026-12-07', state: 'logged' });
  });
});
