import {
  buyStreakFreeze,
  buyTheme,
  getCoins,
  listBadges,
  listCoinHistory,
  listThemes,
  pushEntries,
  selectTheme,
} from '@paisaroll/contracts';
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
  await setUpTracker(u); // +50 coins
  return u;
}

/** Coins from a support adjustment, so tests can afford things (WS10 makes these for real). */
async function grantCoins(u: User, coins: number) {
  await h.db.insert(schema.coinLedger).values({
    userId: u.id,
    type: 'earn',
    reason: 'support_adjustment',
    coins,
    on: '2026-12-06',
    expiresOn: '2027-12-06',
    actor: 'staff:test',
    createdAt: new Date(h.clock.now().getTime() + 1),
  });
}

async function coinsOf(u: User) {
  const res = await u.as('GET', '/coins');
  expectContract(res, getCoins, 200);
  return res.body;
}

const key = (): Record<string, string> => ({ 'idempotency-key': randomUUID() });
const buyFreeze = (u: User, headers = key()) => u.as('POST', '/streak/freezes', undefined, headers);
const buyThemeNow = (u: User, theme: string, headers = key()) =>
  u.as('POST', `/themes/${theme}/purchase`, undefined, headers);
const spends = async (u: User) =>
  (await h.db.select().from(schema.coinLedger).where(eq(schema.coinLedger.userId, u.id))).filter(
    (r) => r.type === 'spend',
  );

async function pushOk(u: User, events: unknown[]) {
  const res = await push(h, u, events);
  expectContract(res, pushEntries, 200);
  return res.body;
}

describe('coins (PRD §9.2, §9.3, §9.9)', () => {
  it('shows the balance from the ledger, the next expiry and up to 4 live tasks', async () => {
    const fresh = await newUser(h);
    expect(await coinsOf(fresh)).toEqual({
      balance: 0,
      nextExpiry: null,
      tasks: [
        { reason: 'tracker_setup', coins: 50, state: 'available', progress: null },
        { reason: 'first_goal', coins: 25, state: 'available', progress: null },
        { reason: 'streak_week', coins: 20, state: 'available', progress: { done: 0, total: 7 } },
        { reason: 'no_spend_day', coins: 5, state: 'available', progress: { done: 0, total: 8 } },
      ],
    });

    const u = await trackedUser();
    await pushOk(u, [ev.noSpend(h)]);
    const coins = await coinsOf(u);
    expect(coins).toMatchObject({ balance: 55, nextExpiry: { coins: 55, on: '2027-12-06' } });
    expect(coins.tasks).toEqual([
      { reason: 'first_goal', coins: 25, state: 'available', progress: null },
      { reason: 'streak_week', coins: 20, state: 'in_progress', progress: { done: 1, total: 7 } },
      { reason: 'no_spend_day', coins: 5, state: 'earned', progress: { done: 1, total: 8 } },
      { reason: 'referral', coins: 100, state: 'available', progress: { done: 0, total: 5 } },
    ]);
  });

  it('lists the history newest first, a page at a time, and only the caller’s', async () => {
    const u = await trackedUser();
    await pushOk(u, [ev.noSpend(h)]);
    await pushOk(u, [ev.create(h, expense(h, rs(40)))]); // takes the 5 back
    const other = await trackedUser();

    const first = await u.as('GET', '/coins/history?limit=2');
    expectContract(first, listCoinHistory, 200);
    expect(first.body.entries.map((e: { reason: string }) => e.reason)).toEqual([
      'reversal',
      'no_spend_day',
    ]);
    expect(first.body.entries[0]).toMatchObject({ type: 'reverse', coins: -5, expiresOn: null });
    const second = await u.as('GET', `/coins/history?limit=2&cursor=${first.body.nextCursor}`);
    expectContract(second, listCoinHistory, 200);
    expect(second.body).toEqual({
      entries: [expect.objectContaining({ reason: 'tracker_setup', coins: 50 })],
      nextCursor: null,
    });

    // Another user's cursor finds nothing of theirs; junk is a 400.
    const leaked = await other.as('GET', `/coins/history?cursor=${first.body.nextCursor}`);
    expectContract(leaked, listCoinHistory, 200);
    expect(leaked.body.entries).toEqual([]);
    expectContract(await u.as('GET', '/coins/history?cursor=bm9wZQ'), listCoinHistory, 400);
  });
});

describe('streak freezes (D6; PRD §9.5 rule 3)', () => {
  it('costs 50 coins, holds at most 2, and needs enough coins', async () => {
    const u = await trackedUser(); // 50 coins
    const first = await buyFreeze(u);
    expectContract(first, buyStreakFreeze, 200);
    expect(first.body.streak.freezesHeld).toBe(1);
    expect(first.body.coins.balance).toBe(0);

    const poor = await buyFreeze(u);
    expectContract(poor, buyStreakFreeze, 409);
    expect(poor.body.error.code).toBe('insufficient_coins');

    await grantCoins(u, 200);
    expectContract(await buyFreeze(u), buyStreakFreeze, 200);
    const third = await buyFreeze(u);
    expectContract(third, buyStreakFreeze, 409);
    expect(third.body.error.code).toBe('max_freezes_held');
    expect((await coinsOf(u)).balance).toBe(150);
    expect(await spends(u)).toHaveLength(2);
  });

  it('answers a retry with the same key once, and refuses the key for another action', async () => {
    const u = await trackedUser();
    await grantCoins(u, 100);
    const headers = key();
    const first = await buyFreeze(u, headers);
    const retry = await buyFreeze(u, headers);
    expectContract(retry, buyStreakFreeze, 200);
    expect(retry.body).toEqual(first.body);
    expect(await spends(u)).toHaveLength(1);

    const reused = await buyThemeNow(u, 'sunset', headers);
    expectContract(reused, buyTheme, 409);
    expect(reused.body.error.code).toBe('idempotency_key_reused');
    expectContract(await buyFreeze(u, {}), buyStreakFreeze, 400);
  });

  it('a bought freeze covers the next missed day', async () => {
    const u = await trackedUser();
    await pushOk(u, [ev.create(h, expense(h, rs(10)))]); // 6 Dec logged
    expectContract(await buyFreeze(u), buyStreakFreeze, 200);
    h.clock.advance(2 * DAY); // 7 Dec missed
    await u.renew();
    const streak = await u.as('GET', '/streak');
    expect(streak.body).toMatchObject({ current: 1, freezesHeld: 0 });
  });
});

describe('Wrap themes (PRD §9.4)', () => {
  it('starts with Classic; buys once with coins; uses only an owned theme', async () => {
    const u = await trackedUser(); // 50 coins
    const list = await u.as('GET', '/themes');
    expectContract(list, listThemes, 200);
    expect(list.body.themes).toEqual([
      { theme: 'classic', priceCoins: 0, owned: true, selected: true },
      { theme: 'sunset', priceCoins: 50, owned: false, selected: false },
      { theme: 'royal_night', priceCoins: 100, owned: false, selected: false },
    ]);

    const notOwned = await u.as('PUT', '/themes/selected', { theme: 'sunset' });
    expectContract(notOwned, selectTheme, 409);
    expect(notOwned.body.error.code).toBe('theme_not_owned');

    const headers = key();
    const bought = await buyThemeNow(u, 'sunset', headers);
    expectContract(bought, buyTheme, 200);
    expect(bought.body.coins.balance).toBe(0);
    expect(bought.body.themes[1]).toMatchObject({ owned: true, selected: false });
    expect((await buyThemeNow(u, 'sunset', headers)).body).toEqual(bought.body);
    expect((await buyThemeNow(u, 'royal_night', headers)).body.error.code).toBe(
      'idempotency_key_reused',
    );

    const again = await buyThemeNow(u, 'sunset');
    expectContract(again, buyTheme, 409);
    expect(again.body.error.code).toBe('theme_owned');
    expect((await buyThemeNow(u, 'classic')).body.error.code).toBe('theme_owned');
    const poor = await buyThemeNow(u, 'royal_night');
    expectContract(poor, buyTheme, 409);
    expect(poor.body.error.code).toBe('insufficient_coins');

    const used = await u.as('PUT', '/themes/selected', { theme: 'sunset' });
    expectContract(used, selectTheme, 200);
    expect(used.body.themes.map((t: { selected: boolean }) => t.selected)).toEqual([
      false,
      true,
      false,
    ]);
    const back = await u.as('PUT', '/themes/selected', { theme: 'classic' });
    expect(back.body.themes.map((t: { selected: boolean }) => t.selected)).toEqual([
      true,
      false,
      false,
    ]);
    expect(await spends(u)).toHaveLength(1);
  });

  it("never shows or changes another user's themes", async () => {
    const a = await trackedUser();
    const b = await trackedUser();
    await buyThemeNow(a, 'sunset');
    const theirs = await b.as('GET', '/themes');
    expect(theirs.body.themes[1]).toMatchObject({ owned: false });
    expect((await b.as('PUT', '/themes/selected', { theme: 'sunset' })).status).toBe(409);
  });
});

describe('badges (PRD §9.7)', () => {
  it('lists all six; 7-Day Streak comes with the first 7 logged days', async () => {
    const u = await trackedUser();
    const none = await u.as('GET', '/badges');
    expectContract(none, listBadges, 200);
    expect(none.body.badges).toEqual(
      ['goal_achiever', 'streak_7', 'no_spend_hero', 'saver_10k', 'a_grade', 'squad_builder'].map(
        (badge) => ({ badge, earnedAt: null }),
      ),
    );
    for (let i = 0; i < 7; i += 1) {
      await pushOk(u, [ev.create(h, expense(h, rs(10)))]);
      h.clock.advance(DAY);
      await u.renew();
    }
    const earned = await u.as('GET', '/streak').then(() => u.as('GET', '/badges'));
    expect(earned.body.badges[1]).toEqual({ badge: 'streak_7', earnedAt: expect.any(String) });
  });

  it('No-Spend Hero needs 8 marks still standing in one cycle (CL 33, CL 75)', async () => {
    const u = await trackedUser();
    for (let i = 0; i < 8; i += 1) {
      await pushOk(u, [ev.noSpend(h)]);
      if (i === 0) await pushOk(u, [ev.create(h, expense(h, rs(10)))]); // clears day 1
      h.clock.advance(DAY);
      await u.renew();
    }
    const hero = async () =>
      (await u.as('GET', '/badges')).body.badges.find(
        (b: { badge: string }) => b.badge === 'no_spend_hero',
      );
    expect(await hero()).toEqual({ badge: 'no_spend_hero', earnedAt: null });
    await pushOk(u, [ev.noSpend(h)]); // the 8th standing mark
    expect(await hero()).toEqual({ badge: 'no_spend_hero', earnedAt: expect.any(String) });
    const [row] = await h.db
      .select()
      .from(schema.userBadges)
      .where(and(eq(schema.userBadges.userId, u.id), eq(schema.userBadges.badge, 'no_spend_hero')));
    expect(row!.ref).toBe('2026-12-01');
  });
});
