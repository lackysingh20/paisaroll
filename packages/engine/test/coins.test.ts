import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { addDays, addMonths, localDate as d } from '../src/dates';
import {
  COIN_RULES,
  HABIT_DAILY_CAP,
  coinBalance,
  coinLots,
  earn,
  expireDue,
  expiringWithin,
  reverse,
  spend,
  type CoinLedger,
} from '../src/habits';

const at = (
  ledger: CoinLedger,
  on: string,
  reason: Parameters<typeof earn>[1]['reason'],
  ref?: string,
) => earn(ledger, { reason, on: d(on), id: `e${ledger.length}`, ...(ref ? { ref } : {}) });
const append = (ledger: CoinLedger, r: ReturnType<typeof earn>) =>
  r.entry ? [...ledger, r.entry] : ledger;

describe('coin earn rules (SH §13.3, master plan §2.3)', () => {
  it('the V1 table: no credit-score check (Phase 2), no Plus 2× (Plus off)', () => {
    expect(Object.fromEntries(Object.entries(COIN_RULES).map(([k, r]) => [k, r.coins]))).toEqual({
      tracker_setup: 50,
      first_goal: 25,
      goal_milestone: 25,
      goal_achieved: 250,
      streak_week: 20,
      no_spend_day: 5,
      lifestyle_within_plan: 50,
      balance_fresh: 20,
      weekly_checkin: 10,
      referral: 100,
    });
    expect(HABIT_DAILY_CAP).toBe(200);
  });

  it('once-only rewards are granted once', () => {
    let l: CoinLedger = [];
    l = append(l, at(l, '2026-12-01', 'tracker_setup'));
    const again = at(l, '2026-12-02', 'tracker_setup');
    expect(again).toEqual({ coins: 0, entry: null, limit: 'once' });
    expect(coinBalance(l)).toBe(50);
  });

  it('goal milestones: once per goal and percentage', () => {
    let l: CoinLedger = [];
    l = append(l, at(l, '2026-12-01', 'goal_milestone', 'g1:25'));
    expect(at(l, '2026-12-02', 'goal_milestone', 'g1:25').coins).toBe(0);
    expect(at(l, '2026-12-02', 'goal_milestone', 'g1:50').coins).toBe(25);
    expect(at(l, '2026-12-02', 'goal_milestone', 'g2:25').coins).toBe(25);
  });

  it('per-month limits count calendar months: 8 no-spend days, 5 referrals, 1 goal reward', () => {
    let l: CoinLedger = [];
    for (let i = 1; i <= 8; i++)
      l = append(l, at(l, `2026-12-${String(i).padStart(2, '0')}`, 'no_spend_day'));
    expect(at(l, '2026-12-20', 'no_spend_day')).toEqual({
      coins: 0,
      entry: null,
      limit: 'per_month',
    });
    expect(at(l, '2027-01-01', 'no_spend_day').coins).toBe(5);

    l = append(l, at(l, '2026-12-10', 'goal_achieved', 'g1'));
    expect(at(l, '2026-12-28', 'goal_achieved', 'g2').coins).toBe(0);
    expect(at(l, '2027-01-02', 'goal_achieved', 'g2').coins).toBe(250);
    expect(at(l, '2027-01-02', 'goal_achieved', 'g1').coins).toBe(0);

    for (let i = 0; i < 5; i++) l = append(l, at(l, '2026-12-15', 'referral', `f${i}`));
    expect(at(l, '2026-12-16', 'referral', 'f9').coins).toBe(0);
  });

  it('weekly check-in: 10 coins once a week (ref = the week), a habit reward (PRD §9.9; contract)', () => {
    const one = at([], '2026-12-13', 'weekly_checkin', '2026-12-13');
    expect(one.coins).toBe(10);
    const l = append([], one);
    expect(at(l, '2026-12-13', 'weekly_checkin', '2026-12-13')).toMatchObject({
      coins: 0,
      limit: 'per_ref',
    });
    expect(at(l, '2026-12-20', 'weekly_checkin', '2026-12-20').coins).toBe(10);
    expect(COIN_RULES.weekly_checkin.habit).toBe(true);
    expect(() => at([], '2026-12-13', 'weekly_checkin')).toThrow();
  });

  it('cycle rewards are once per cycle (ref = cycle start)', () => {
    let l: CoinLedger = [];
    l = append(l, at(l, '2026-12-01', 'balance_fresh', '2026-11-01'));
    expect(at(l, '2026-12-01', 'balance_fresh', '2026-11-01').coins).toBe(0);
    expect(at(l, '2027-01-01', 'balance_fresh', '2026-12-01').coins).toBe(20);
  });

  it('habit coins stop at 200 a day; the last grant is partial; one-off rewards are not capped', () => {
    const habits: CoinLedger = Array.from({ length: 9 }, (_, i) => ({
      id: `h${i}`,
      type: 'earn' as const,
      reason: 'streak_week' as const,
      amount: 20,
      on: d('2026-12-05'),
      expiresOn: d('2027-12-05'),
    }));
    expect(coinBalance(habits)).toBe(180);
    const partial = at(habits, '2026-12-05', 'balance_fresh', 'c1');
    expect(partial.coins).toBe(20);
    const full = append(habits, partial);
    expect(at(full, '2026-12-05', 'no_spend_day')).toEqual({
      coins: 0,
      entry: null,
      limit: 'daily_cap',
    });
    expect(at(full, '2026-12-06', 'no_spend_day').coins).toBe(5);
    expect(at(full, '2026-12-05', 'tracker_setup').coins).toBe(50);
    const capped = earn(append(habits, at(habits, '2026-12-05', 'no_spend_day')), {
      reason: 'lifestyle_within_plan',
      on: d('2026-12-05'),
      id: 'x',
      ref: 'c1',
    });
    expect(capped.coins).toBe(15);
  });

  it('a referral or goal ref is required where the rule is per ref', () => {
    expect(() => earn([], { reason: 'goal_milestone', on: d('2026-12-01'), id: 'a' })).toThrow();
  });
});

describe('ledger: balance, FIFO and 12-month expiry (SH §13.1, §13.7)', () => {
  const earnOn = (id: string, on: string, amount: number) => ({
    id,
    type: 'earn' as const,
    reason: 'tracker_setup' as const,
    amount,
    on: d(on),
    expiresOn: addMonths(d(on), 12),
  });

  it('earned coins expire 12 months after they are earned', () => {
    const r = at([], '2026-12-05', 'tracker_setup');
    expect(r.entry!.expiresOn).toBe('2027-12-05');
    expect(at([], '2028-02-29', 'tracker_setup').entry!.expiresOn).toBe('2029-02-28');
  });

  it('spending takes the oldest coins first', () => {
    let l: CoinLedger = [earnOn('a', '2026-01-10', 60), earnOn('b', '2026-06-10', 100)];
    const s = spend(l, { amount: 80, on: d('2026-07-01'), id: 's1', reason: 'streak_freeze' });
    expect(s.ok).toBe(true);
    l = [...l, s.ok ? s.entry : (null as never)];
    expect(coinLots(l)).toEqual([
      { id: 'a', remaining: 0, expiresOn: '2027-01-10' },
      { id: 'b', remaining: 80, expiresOn: '2027-06-10' },
    ]);
    expect(coinBalance(l)).toBe(80);
  });

  it('expiry removes what is left of each expired lot, once', () => {
    let l: CoinLedger = [earnOn('a', '2026-01-10', 60), earnOn('b', '2026-06-10', 100)];
    l = [...l, { id: 's1', type: 'spend', reason: 'wrap_theme', amount: -50, on: d('2026-03-01') }];
    const due = expireDue(l, d('2027-01-10'), (lot) => `x-${lot}`);
    expect(due).toEqual([
      { id: 'x-a', type: 'expire', reason: 'expiry', amount: -10, on: '2027-01-10', ref: 'a' },
    ]);
    l = [...l, ...due];
    expect(expireDue(l, d('2027-01-11'), (lot) => `y-${lot}`)).toEqual([]);
    expect(coinBalance(l)).toBe(100);
  });

  it('spending never uses expired coins, even before the nightly job has run', () => {
    const l: CoinLedger = [earnOn('a', '2025-12-01', 100), earnOn('b', '2026-11-01', 30)];
    expect(spend(l, { amount: 50, on: d('2026-12-05'), id: 's', reason: 'wrap_theme' })).toEqual({
      ok: false,
      reason: 'insufficient_coins',
    });
  });

  it('a spend recorded before the expiry job ran skips the expired lot', () => {
    const l: CoinLedger = [
      earnOn('a', '2025-12-01', 100),
      earnOn('b', '2026-11-01', 100),
      { id: 's', type: 'spend', reason: 'wrap_theme', amount: -50, on: d('2026-12-05') },
    ];
    expect(coinLots(l).map((x) => x.remaining)).toEqual([100, 50]);
    expect(expireDue(l, d('2026-12-06'), (lot) => `x-${lot}`).map((e) => e.amount)).toEqual([-100]);
  });

  it('warns about coins expiring in the next 30 days', () => {
    const l: CoinLedger = [earnOn('a', '2026-01-10', 60), earnOn('b', '2026-06-10', 100)];
    expect(expiringWithin(l, d('2026-12-15'), 30)).toEqual({ coins: 60, on: '2027-01-10' });
    expect(expiringWithin(l, d('2026-12-01'), 30)).toEqual({ coins: 0, on: null });
  });

  it('the warning names the earliest date and only the coins due then', () => {
    const l: CoinLedger = [
      earnOn('a', '2026-01-20', 40),
      earnOn('b', '2026-01-12', 60),
      earnOn('c', '2026-01-12', 5),
    ];
    expect(expiringWithin(l, d('2026-12-20'), 30)).toEqual({ coins: 65, on: '2027-01-12' });
  });

  it('rejects a non-positive spend and a reversal of an unknown reward', () => {
    expect(() =>
      spend([], { amount: 0, on: d('2026-12-01'), id: 's', reason: 'wrap_theme' }),
    ).toThrow(RangeError);
    expect(() => reverse([], { earnId: 'nope', on: d('2026-12-01'), id: 'r' })).toThrow();
  });

  // Conflict log 34 (owner, 2026-12-06): reverse only the coins still unspent; never below zero.
  it('a reversal takes back only the coins of that reward still unspent', () => {
    let l: CoinLedger = [
      earnOn('a', '2026-01-10', 60),
      { ...earnOn('g', '2026-06-10', 250), reason: 'goal_achieved', ref: 'goal1' },
    ];
    l = [...l, { id: 's', type: 'spend', reason: 'wrap_theme', amount: -100, on: d('2026-06-11') }];
    const r = reverse(l, { earnId: 'g', on: d('2026-06-20'), id: 'r' });
    expect(r.coins).toBe(210);
    expect(r.entry).toEqual({
      id: 'r',
      type: 'reverse',
      reason: 'reversal',
      amount: -210,
      on: '2026-06-20',
      ref: 'g',
    });
    l = [...l, r.entry!];
    expect(coinBalance(l)).toBe(0);
    expect(coinLots(l).map((x) => x.remaining)).toEqual([0, 0]);
  });

  it('a reward whose coins are all spent reverses nothing, and later coins are untouched', () => {
    let l: CoinLedger = [earnOn('g', '2026-06-10', 250)];
    l = [...l, { id: 's', type: 'spend', reason: 'wrap_theme', amount: -250, on: d('2026-06-11') }];
    expect(reverse(l, { earnId: 'g', on: d('2026-06-20'), id: 'r' })).toEqual({
      coins: 0,
      entry: null,
    });
    l = [...l, earnOn('n', '2026-07-01', 300)];
    expect(coinBalance(l)).toBe(300);
    expect(coinLots(l).find((x) => x.id === 'n')!.remaining).toBe(300);
  });

  it('properties: balance is the ledger sum; lots never go negative; spends never overdraw', () => {
    const op = fc.oneof(
      fc.record({ k: fc.constant('earn' as const), n: fc.integer({ min: 1, max: 300 }) }),
      fc.record({ k: fc.constant('spend' as const), n: fc.integer({ min: 1, max: 400 }) }),
      fc.record({ k: fc.constant('wait' as const), n: fc.integer({ min: 1, max: 120 }) }),
      fc.record({ k: fc.constant('reverse' as const), n: fc.integer({ min: 0, max: 39 }) }),
    );
    fc.assert(
      fc.property(fc.array(op, { maxLength: 40 }), (ops) => {
        let l: CoinLedger = [];
        let day = d('2026-01-01');
        let i = 0;
        for (const o of ops) {
          i++;
          if (o.k === 'wait') {
            day = addDays(day, o.n);
            l = [...l, ...expireDue(l, day, (lot) => `x${i}-${lot}`)];
          } else if (o.k === 'earn') {
            l = [...l, { ...earnOn(`e${i}`, day, o.n) }];
          } else if (o.k === 'reverse') {
            const earns = l.filter((e) => e.type === 'earn');
            if (earns.length > 0) {
              const r = reverse(l, { earnId: earns[o.n % earns.length]!.id, on: day, id: `r${i}` });
              if (r.entry) l = [...l, r.entry];
            }
          } else {
            const before = coinBalance(l);
            const r = spend(l, { amount: o.n, on: day, id: `s${i}`, reason: 'wrap_theme' });
            const available = coinLots(l)
              .filter((lot) => lot.expiresOn > day)
              .reduce((s, lot) => s + lot.remaining, 0);
            if (r.ok) {
              l = [...l, r.entry];
              expect(coinBalance(l)).toBe(before - o.n);
            } else expect(available).toBeLessThan(o.n);
          }
          expect(coinBalance(l)).toBe(l.reduce((s, e) => s + e.amount, 0));
          expect(coinBalance(l)).toBeGreaterThanOrEqual(0);
          for (const lot of coinLots(l)) expect(lot.remaining).toBeGreaterThanOrEqual(0);
        }
      }),
    );
  });
});
