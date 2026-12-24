import { describe, expect, it } from 'vitest';
import { localDate as d } from '../src/dates';
import {
  clearNoSpendMark,
  closeDay,
  COIN_RULES,
  earn,
  expiringWithin,
  NEW_STREAK,
  reverse,
  spend,
  type CoinEarnReason,
  type CoinLedger,
} from '../src/habits';

// The edges of engine-spec §12 that no other test held: each was found by changing one operator or
// number in src/habits and seeing every test still pass.

const give = (
  ledger: CoinLedger,
  reason: CoinEarnReason,
  on: string,
  id: string,
  ref?: string,
): CoinLedger => {
  const { entry } = earn(ledger, { reason, on: d(on), id, ...(ref === undefined ? {} : { ref }) });
  if (!entry) throw new Error(`${reason} not granted`);
  return [...ledger, entry];
};

describe('§12.4 limits: what may be earned again', () => {
  const LIMIT: Record<CoinEarnReason, 'once' | 'per_ref' | 'per_day' | undefined> = {
    tracker_setup: 'once',
    first_goal: 'once',
    goal_milestone: 'per_ref',
    goal_achieved: 'per_ref',
    streak_week: undefined,
    no_spend_day: 'per_day',
    lifestyle_within_plan: 'per_ref',
    balance_fresh: 'per_ref',
    weekly_checkin: 'per_ref',
    referral: 'per_ref',
  };
  it.each(Object.entries(LIMIT) as [CoinEarnReason, string | undefined][])(
    '%s a second time, for the same thing on the same day: %s',
    (reason, limit) => {
      const ref = 'perRef' in COIN_RULES[reason] ? 'a' : undefined;
      const ledger = give([], reason, '2026-12-01', '1', ref);
      const again = { reason, on: d('2026-12-01'), id: '2', ...(ref ? { ref } : {}) };
      expect(earn(ledger, again).limit).toBe(limit);
    },
  );

  it('only habit rewards count towards the 200 a day', () => {
    let ledger: CoinLedger = give([], 'first_goal', '2026-12-01', 'g');
    for (const m of ['25', '50', '75']) ledger = give(ledger, 'goal_milestone', '2026-12-01', m, m);
    for (let i = 0; i < 10; i++) ledger = give(ledger, 'streak_week', '2026-12-01', `w${i}`);
    expect(ledger.reduce((s, e) => s + e.amount, 0)).toBe(300); // 100 one-off + the full 200
    const next = { reason: 'weekly_checkin', on: d('2026-12-01'), id: 'c', ref: 'w' } as const;
    expect(earn(ledger, next)).toEqual({ coins: 0, entry: null, limit: 'daily_cap' });
  });
});

describe('§12.4 rules 3 and 4: the day coins expire', () => {
  const lot = give([], 'tracker_setup', '2026-12-06', 'a'); // expires 2027-12-06
  const buy = (ledger: CoinLedger, on: string) =>
    spend(ledger, { amount: 50, on: d(on), id: 's', reason: 'streak_freeze' });

  it('can be spent the day before, not on the day', () => {
    expect(buy(lot, '2027-12-05').ok).toBe(true);
    expect(buy(lot, '2027-12-06')).toEqual({ ok: false, reason: 'insufficient_coins' });
  });

  it('a spend that day comes out of the newer coins, so the old ones still expire whole', () => {
    const two = give(lot, 'goal_achieved', '2027-01-01', 'b', 'goal');
    const bought = buy(two, '2027-12-06');
    if (!bought.ok) throw new Error(bought.reason);
    expect(
      reverse([...two, bought.entry], { earnId: 'b', on: d('2027-12-07'), id: 'r' }).coins,
    ).toBe(200);
  });

  it('the 30-day warning starts exactly 30 days before and stops on the day', () => {
    const due = { coins: 50, on: '2027-12-06' };
    const none = { coins: 0, on: null };
    expect(expiringWithin(lot, d('2027-11-05'), 30)).toEqual(none);
    expect(expiringWithin(lot, d('2027-11-06'), 30)).toEqual(due);
    expect(expiringWithin(lot, d('2027-12-05'), 30)).toEqual(due);
    expect(expiringWithin(lot, d('2027-12-06'), 30)).toEqual(none);
  });
});

describe('§12.3 rule 4 and §12.4 rule 6: the right reward is taken back', () => {
  it('clearing a mark reverses that day’s no-spend coins, not another reward or another day', () => {
    let ledger: CoinLedger = give([], 'streak_week', '2026-12-03', 'week');
    ledger = give(ledger, 'no_spend_day', '2026-12-02', 'earlier');
    ledger = give(ledger, 'no_spend_day', '2026-12-03', 'that-day');
    const cleared = clearNoSpendMark({
      ledger,
      expenseOn: d('2026-12-03'),
      markedDays: [d('2026-12-02'), d('2026-12-03')],
      today: d('2026-12-04'),
      id: 'r',
    });
    expect(cleared).toMatchObject({ cleared: true, coins: 5, reversal: { ref: 'that-day' } });
  });

  it('an unknown reward can’t be reversed, even when there are others', () => {
    const ledger = give([], 'tracker_setup', '2026-12-01', 'a');
    expect(() => reverse(ledger, { earnId: 'b', on: d('2026-12-02'), id: 'r' })).toThrow(
      'no earn entry b',
    );
  });
});

it('§12.2: a new streak starts at nothing, and only an active day can complete a week', () => {
  expect(NEW_STREAK).toEqual({ current: 0, best: 0, freezesHeld: 0 });
  const missed = (current: number, freezesHeld: number) =>
    closeDay({ current, best: 7, freezesHeld }, false).weekCompleted;
  expect([missed(0, 0), missed(7, 0), missed(7, 1)]).toEqual([false, false, false]);
});
