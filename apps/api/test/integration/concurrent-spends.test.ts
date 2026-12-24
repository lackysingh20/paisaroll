import {
  buyStreakFreeze,
  buyTheme,
  getCoins,
  getStreak,
  listThemes,
  type Theme,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import type { LocalDate } from '@paisaroll/engine';
import { asc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { adjustCoins } from '../../src/modules/coins';
import { expectContract, useHarness } from '../support/harness';
import { istDay, newUser, type User } from './domain/helpers';

/**
 * Two different purchases at the same moment, from two phones or two taps, when the coins cover
 * only one (PRD §9.4, §9.5; api.md rule 8). One goes through and the other is told there aren't
 * enough coins: coins are never spent twice, and nothing is given without being paid for.
 */
const h = useHarness();
/** Enough rounds for either side to come first. */
const ROUNDS = Array.from({ length: 6 }, (_, i) => ({ round: i + 1 }));

const freeze = (u: User) =>
  u.as('POST', '/streak/freezes', undefined, { 'idempotency-key': randomUUID() });
const theme = (u: User, name: 'sunset' | 'royal_night') =>
  u.as('POST', `/themes/${name}/purchase`, undefined, { 'idempotency-key': randomUUID() });

async function adjust(u: User, coins: number) {
  return h.db.transaction((tx) =>
    adjustCoins(tx, h.deps, u.id, {
      coins,
      on: istDay(h.clock.now()) as LocalDate,
      actor: 'staff:test',
      idempotencyKey: randomUUID(),
    }),
  );
}

async function memberWith(coins: number) {
  const u = await newUser(h);
  expect(await adjust(u, coins)).not.toBeNull();
  return u;
}

/** What the member has now, as the app reads it, and the spends behind it. */
async function holdings(u: User) {
  const coins = await u.as('GET', '/coins');
  expectContract(coins, getCoins, 200);
  const streak = await u.as('GET', '/streak');
  expectContract(streak, getStreak, 200);
  const themes = await u.as('GET', '/themes');
  expectContract(themes, listThemes, 200);
  const rows = await h.db
    .select()
    .from(schema.coinLedger)
    .where(eq(schema.coinLedger.userId, u.id))
    .orderBy(asc(schema.coinLedger.createdAt));
  expect(coins.body.balance).toBe(rows.reduce((sum, r) => sum + r.coins, 0));
  return {
    balance: coins.body.balance as number,
    freezes: streak.body.freezesHeld as number,
    themes: (themes.body.themes as z.infer<typeof Theme>[])
      .filter((t) => t.owned && t.theme !== 'classic')
      .map((t) => t.theme),
    spends: rows.filter((r) => r.type === 'spend').map((r) => r.reason),
  };
}

type Answer = Awaited<ReturnType<User['as']>>;
/** Exactly one of the answers went through; the other is the documented refusal. */
function oneOf(answers: [Answer, Answer], routes: Parameters<typeof expectContract>[1][]) {
  const won = answers.findIndex((a) => a.status === 200);
  expect(answers.map((a) => a.status).sort()).toEqual([200, 409]);
  expectContract(answers[won]!, routes[won]!, 200);
  expectContract(answers[1 - won]!, routes[1 - won]!, 409);
  return { won, refusal: answers[1 - won]!.body.error.code as string };
}

describe('two purchases at once with coins for one', () => {
  it.each(ROUNDS)('a freeze and a theme (round $round)', async () => {
    const u = await memberWith(50);
    const { won, refusal } = oneOf(await Promise.all([freeze(u), theme(u, 'sunset')]), [
      buyStreakFreeze,
      buyTheme,
    ]);
    expect(refusal).toBe('insufficient_coins');
    expect(await holdings(u)).toEqual(
      won === 0
        ? { balance: 0, freezes: 1, themes: [], spends: ['streak_freeze'] }
        : { balance: 0, freezes: 0, themes: ['sunset'], spends: ['wrap_theme'] },
    );
  });

  it.each(ROUNDS)('two freezes (round $round)', async () => {
    const u = await memberWith(50);
    const { refusal } = oneOf(await Promise.all([freeze(u), freeze(u)]), [
      buyStreakFreeze,
      buyStreakFreeze,
    ]);
    expect(refusal).toBe('insufficient_coins');
    expect(await holdings(u)).toEqual({
      balance: 0,
      freezes: 1,
      themes: [],
      spends: ['streak_freeze'],
    });
  });

  it.each(ROUNDS)('two themes at different prices (round $round)', async () => {
    const u = await memberWith(100);
    const { won, refusal } = oneOf(
      await Promise.all([theme(u, 'sunset'), theme(u, 'royal_night')]),
      [buyTheme, buyTheme],
    );
    expect(refusal).toBe('insufficient_coins');
    expect(await holdings(u)).toEqual({
      balance: won === 0 ? 50 : 0,
      freezes: 0,
      themes: [won === 0 ? 'sunset' : 'royal_night'],
      spends: ['wrap_theme'],
    });
  });
});

describe('two purchases at once with coins for both', () => {
  it('a freeze and a theme both go through', async () => {
    const u = await memberWith(100);
    const [a, b] = await Promise.all([freeze(u), theme(u, 'sunset')]);
    expectContract(a, buyStreakFreeze, 200);
    expectContract(b, buyTheme, 200);
    expect(await holdings(u)).toMatchObject({ balance: 0, freezes: 1, themes: ['sunset'] });
  });

  it('two freezes with one already held: the second is refused at the limit, and not charged', async () => {
    const u = await memberWith(200);
    expectContract(await freeze(u), buyStreakFreeze, 200);
    const { refusal } = oneOf(await Promise.all([freeze(u), freeze(u)]), [
      buyStreakFreeze,
      buyStreakFreeze,
    ]);
    expect(refusal).toBe('max_freezes_held');
    expect(await holdings(u)).toMatchObject({ balance: 100, freezes: 2 });
  });

  it('the same theme twice: the second is told it is theirs already, and not charged', async () => {
    const u = await memberWith(100);
    const { refusal } = oneOf(await Promise.all([theme(u, 'sunset'), theme(u, 'sunset')]), [
      buyTheme,
      buyTheme,
    ]);
    expect(refusal).toBe('theme_owned');
    expect(await holdings(u)).toMatchObject({ balance: 50, themes: ['sunset'] });
  });
});

it.each(ROUNDS)(
  'a purchase and a staff removal at once: only one gets the coins (round $round)',
  async () => {
    const u = await memberWith(50);
    const [bought, removed] = await Promise.all([freeze(u), adjust(u, -50)]);
    expect(bought.status === 200).toBe(removed === null);
    if (removed !== null) {
      expectContract(bought, buyStreakFreeze, 409);
      expect(bought.body.error.code).toBe('insufficient_coins');
    }
    expect(await holdings(u)).toMatchObject({ balance: 0, freezes: removed === null ? 1 : 0 });
    const held = await h.db
      .select()
      .from(schema.streakFreezes)
      .where(eq(schema.streakFreezes.userId, u.id));
    expect(held).toHaveLength(removed === null ? 1 : 0);
  },
);
