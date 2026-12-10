import { describe, expect, it } from 'vitest';
import { addDays, localDate as d } from '../src/dates';
import {
  NO_SPEND_HERO_DAYS,
  clearNoSpendMark,
  closeDay,
  coinBalance,
  earn,
  noSpendCheck,
  noSpendHero,
  NEW_STREAK,
  spend,
  type CoinLedger,
} from '../src/habits';
import { entryDateStatus } from '../src/tracker';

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

// Conflict log 70 (owner, 2026-12-10; engine-spec §12.3 rule 4, G13; WS1-33): an expense dated on a
// marked day, added afterwards, clears the mark and reverses that day's no-spend coins under CL 34.
// The streak day stays counted, because the tap was logged that day.
describe('a spend on a day marked "No spend today" (conflict log 70)', () => {
  const D = d('2026-11-20');
  const spent = (ledger: CoinLedger, amount: number): CoinLedger => {
    const r = spend(ledger, { amount, on: D, id: 's', reason: 'wrap_theme' });
    if (!r.ok) throw new Error(r.reason);
    return [...ledger, r.entry];
  };
  const tapped = (): CoinLedger => [
    earn([], { reason: 'no_spend_day', on: D, id: 'tap-D' }).entry!,
  ];

  it('S-15: tap on D (5 coins, unspent); on D+1 an expense dated D clears the mark and reverses the 5 coins; D stays a streak day', () => {
    const start = { current: 4, best: 4, freezesHeld: 0 };
    const ledger = tapped();
    expect(coinBalance(ledger)).toBe(5);
    const closedD = closeDay(start, true); // the tap is D's entry
    expect(closedD.state.current).toBe(5);

    const r = clearNoSpendMark({
      ledger,
      expenseOn: D,
      markedDays: [D],
      today: addDays(D, 1),
      id: 'rev-1',
    });
    expect(r).toEqual({
      cleared: true,
      coins: 5,
      reversal: {
        id: 'rev-1',
        type: 'reverse',
        reason: 'reversal',
        amount: -5,
        on: '2026-11-21',
        ref: 'tap-D',
      },
    });
    expect(coinBalance([...ledger, r.reversal!])).toBe(0);
    // closing D again (the server re-closes the last 3 days on every push) still counts the tap
    expect(closeDay(start, true)).toEqual(closedD);
  });

  it('applies to an expense added later the same day, and to a late entry under CL 63', () => {
    expect(
      clearNoSpendMark({ ledger: tapped(), expenseOn: D, markedDays: [D], today: D, id: 'r' }),
    ).toMatchObject({ cleared: true, coins: 5 });
    const closedDay = d('2026-11-30');
    const ledger = [earn([], { reason: 'no_spend_day', on: closedDay, id: 'tap' }).entry!];
    expect(entryDateStatus(closedDay, d('2026-12-05'), 1)).toBe('late_closed');
    expect(
      clearNoSpendMark({
        ledger,
        expenseOn: closedDay,
        markedDays: [closedDay],
        today: d('2026-12-05'),
        id: 'r',
      }),
    ).toMatchObject({ cleared: true, coins: 5 });
  });

  it('takes back only the coins still unspent; the balance never goes below zero (CL 34)', () => {
    const partly = spent(tapped(), 3);
    const r = clearNoSpendMark({
      ledger: partly,
      expenseOn: D,
      markedDays: [D],
      today: D,
      id: 'r',
    });
    expect(r.coins).toBe(2);
    expect(coinBalance([...partly, r.reversal!])).toBe(0);

    const all = spent(tapped(), 5);
    expect(
      clearNoSpendMark({ ledger: all, expenseOn: D, markedDays: [D], today: D, id: 'r' }),
    ).toEqual({ cleared: true, coins: 0, reversal: null });
  });

  it('a mark that earned nothing (a limit was hit) is cleared with nothing to reverse', () => {
    expect(
      clearNoSpendMark({ ledger: [], expenseOn: D, markedDays: [D], today: D, id: 'r' }),
    ).toEqual({
      cleared: true,
      coins: 0,
      reversal: null,
    });
  });

  it('an expense on a day with no mark changes nothing', () => {
    expect(
      clearNoSpendMark({
        ledger: tapped(),
        expenseOn: addDays(D, -1),
        markedDays: [D],
        today: D,
        id: 'r',
      }),
    ).toEqual({ cleared: false, coins: 0, reversal: null });
  });

  it('never reverses twice: a second expense that day finds nothing left to take back', () => {
    const ledger = tapped();
    const first = clearNoSpendMark({ ledger, expenseOn: D, markedDays: [D], today: D, id: 'r1' });
    const after = [...ledger, first.reversal!];
    expect(
      clearNoSpendMark({ ledger: after, expenseOn: D, markedDays: [D], today: D, id: 'r2' }),
    ).toEqual({ cleared: true, coins: 0, reversal: null });
    expect(
      clearNoSpendMark({ ledger: after, expenseOn: D, markedDays: [], today: D, id: 'r2' }),
    ).toEqual({ cleared: false, coins: 0, reversal: null });
  });
});
