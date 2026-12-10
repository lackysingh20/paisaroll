import { getStreak, pushEntries } from '@paisaroll/contracts';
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

  it('uses a held freeze on a missed day and gives it back when that day arrives late (S-9)', async () => {
    const u = await trackedUser();
    await pushOk(u, [ev.create(h, expense(h, rs(100)))]); // 6 Dec
    const [spend] = await h.db
      .insert(schema.coinLedger)
      .values({
        userId: u.id,
        type: 'spend',
        reason: 'streak_freeze',
        coins: -50,
        on: '2026-12-06',
      })
      .returning();
    const [freeze] = await h.db
      .insert(schema.streakFreezes)
      .values({ userId: u.id, coinEntryId: spend!.id, purchasedAt: h.clock.now() })
      .returning();

    // Saved offline at 20:00 IST on 7 Dec; the phone comes online at 09:00 IST on 8 Dec.
    const savedAt = new Date('2026-12-07T14:30:00.000Z');
    const offline = ev.create(
      h,
      expense(h, rs(80), { entryDate: '2026-12-07' }),
      randomUUID(),
      savedAt,
    );
    h.clock.set('2026-12-08T03:30:00.000Z');
    await u.renew();
    expect(await streakOf(u)).toMatchObject({ current: 1, freezesHeld: 0, todayLogged: false });

    const res = await pushOk(u, [offline]);
    expect(res.authoritative.streak).toEqual({
      current: 2,
      best: 2,
      freezesHeld: 1,
      todayLogged: false,
      lastLoggedDay: '2026-12-07',
    });
    const [after] = await h.db
      .select()
      .from(schema.streakFreezes)
      .where(eq(schema.streakFreezes.id, freeze!.id));
    expect(after!.usedForDay).toBeNull();
    expect(after!.returnedAt).not.toBeNull();
  });

  it('pays the weekly coins once on every 7th streak day (SH §13.3)', async () => {
    const u = await trackedUser();
    for (let i = 0; i < 7; i += 1) {
      await pushOk(u, [ev.create(h, expense(h, rs(10)))]);
      await nextDay(u);
    }
    expect(await streakOf(u)).toMatchObject({ current: 7, best: 7, todayLogged: false });
    await streakOf(u);
    const weekly = (await ledger(u.id)).filter((r) => r.reason === 'streak_week');
    expect(weekly).toEqual([expect.objectContaining({ coins: 20, on: '2026-12-12' })]);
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
      expect.objectContaining({ coins: -5, reversesId: earned.id }),
    ]);
    const [mark] = await h.db
      .select()
      .from(schema.noSpendDays)
      .where(and(eq(schema.noSpendDays.userId, u.id), eq(schema.noSpendDays.day, '2026-12-06')));
    expect(mark!.cancelledAt).not.toBeNull();

    // A second spend that day takes nothing more.
    await pushOk(u, [ev.create(h, expense(h, rs(40)))]);
    expect((await ledger(u.id)).filter((r) => r.type === 'reverse')).toHaveLength(1);
  });
});
