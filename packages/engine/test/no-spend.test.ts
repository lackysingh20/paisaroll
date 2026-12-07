import { describe, expect, it } from 'vitest';
import { localDate as d } from '../src/dates';
import {
  NO_SPEND_HERO_DAYS,
  closeDay,
  earn,
  noSpendCheck,
  noSpendHero,
  NEW_STREAK,
  type CoinLedger,
} from '../src/habits';

// Conflict log 33 (owner, 2026-12-06): the user taps "No spend today". It counts as that day's
// entry for the streak and earns 5 coins (8 a month); 8 in a cycle earns No-Spend Hero.
describe('no-spend days (conflict log 33)', () => {
  const today = d('2026-11-20');

  it('can be marked only for today, and only with no expense logged that day', () => {
    expect(noSpendCheck({ day: today, today, expenseDays: [d('2026-11-19')] })).toEqual({
      ok: true,
    });
    expect(noSpendCheck({ day: today, today, expenseDays: [today] })).toEqual({
      ok: false,
      reason: 'has_expenses',
    });
    expect(noSpendCheck({ day: d('2026-11-19'), today, expenseDays: [] })).toEqual({
      ok: false,
      reason: 'not_today',
    });
  });

  it('counts as the day’s entry for the streak', () => {
    expect(closeDay(NEW_STREAK, true).outcome).toBe('extended');
  });

  it('earns 5 coins once per day, at most 8 a month', () => {
    let l: CoinLedger = [];
    const tap = (day: string) =>
      earn(l, { reason: 'no_spend_day', on: d(day), id: `n${l.length}` });
    expect(tap('2026-11-01')).toMatchObject({ coins: 5 });
    l = [...l, tap('2026-11-01').entry!];
    expect(tap('2026-11-01')).toMatchObject({ coins: 0, limit: 'per_day' });
    for (let i = 2; i <= 8; i++) l = [...l, tap(`2026-11-0${i}`).entry!];
    expect(tap('2026-11-09')).toMatchObject({ coins: 0, limit: 'per_month' });
    expect(tap('2026-12-01')).toMatchObject({ coins: 5 });
  });

  it('No-Spend Hero: 8 no-spend days in one cycle', () => {
    const cycle = { start: d('2026-11-01'), end: d('2026-11-30') };
    const days = (...n: number[]) => n.map((i) => d(`2026-11-${String(i).padStart(2, '0')}`));
    expect(NO_SPEND_HERO_DAYS).toBe(8);
    expect(noSpendHero(days(1, 2, 3, 4, 5, 6, 7, 30), cycle)).toBe(true);
    expect(noSpendHero(days(1, 2, 3, 4, 5, 6, 7, 7), cycle)).toBe(false);
    expect(noSpendHero([...days(1, 2, 3, 4, 5, 6, 7), d('2026-12-01')], cycle)).toBe(false);
  });
});
