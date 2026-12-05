import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { buyFreeze, closeDay, FREEZE, NEW_STREAK, type StreakState } from '../../src/habits';

const run = (days: string, start: StreakState = NEW_STREAK) =>
  [...days].reduce((s, c) => closeDay(s, c === 'x').state, start);

// D6: strict daily streak plus a freeze bought with coins: 50 coins, hold at most 2,
// applied automatically on a missed day, no repair after a break, never sold for money.
describe('golden: D6 streak and freeze', () => {
  it('the freeze costs 50 coins and at most 2 are held', () => {
    expect(FREEZE).toEqual({ costCoins: 50, maxHeld: 2 });
  });

  it('a day with an entry extends the streak; a missed day without a freeze breaks it', () => {
    expect(run('xxx')).toEqual({ current: 3, best: 3, freezesHeld: 0 });
    expect(run('xxx.')).toEqual({ current: 0, best: 3, freezesHeld: 0 });
    expect(closeDay(run('xxx'), false).outcome).toBe('broken');
  });

  it('a missed day uses a held freeze automatically and keeps the streak, without adding to it', () => {
    const s = { ...run('xxx'), freezesHeld: 2 };
    const r = closeDay(s, false);
    expect(r.outcome).toBe('frozen');
    expect(r.state).toEqual({ current: 3, best: 3, freezesHeld: 1 });
    expect(run('.x', s)).toEqual({ current: 4, best: 4, freezesHeld: 1 });
  });

  it('two freezes cover two missed days; the third missed day breaks the streak', () => {
    const s = { ...run('xxxxx'), freezesHeld: 2 };
    expect(run('..', s)).toEqual({ current: 5, best: 5, freezesHeld: 0 });
    expect(run('...', s)).toEqual({ current: 0, best: 5, freezesHeld: 0 });
  });

  it('no repair: after a break the streak restarts from 1', () => {
    expect(run('xxxx.x')).toEqual({ current: 1, best: 4, freezesHeld: 0 });
  });

  it('with no streak running, a missed day uses no freeze', () => {
    const r = closeDay({ current: 0, best: 9, freezesHeld: 2 }, false);
    expect(r.outcome).toBe('idle');
    expect(r.state.freezesHeld).toBe(2);
  });

  it('buying: 50 coins, refused at 2 held or with too few coins', () => {
    expect(buyFreeze({ ...NEW_STREAK, freezesHeld: 1 }, 50)).toEqual({
      ok: true,
      state: { ...NEW_STREAK, freezesHeld: 2 },
      coins: 50,
    });
    expect(buyFreeze({ ...NEW_STREAK, freezesHeld: 2 }, 500)).toEqual({
      ok: false,
      reason: 'max_held',
    });
    expect(buyFreeze(NEW_STREAK, 49)).toEqual({ ok: false, reason: 'insufficient_coins' });
  });

  it('every 7th streak day earns the weekly reward; frozen days do not count', () => {
    const s = run('xxxxxx');
    expect(closeDay(s, true).weekCompleted).toBe(true);
    expect(closeDay(run('x'), true).weekCompleted).toBe(false);
    const frozen = closeDay({ ...s, freezesHeld: 1 }, false);
    expect(frozen.weekCompleted).toBe(false);
    expect(closeDay(frozen.state, true).weekCompleted).toBe(true);
  });

  it('properties: freezes stay within 0–2; best ≥ current; current never negative', () => {
    fc.assert(
      fc.property(
        fc.array(fc.oneof(fc.boolean(), fc.constant('buy' as const)), { maxLength: 60 }),
        (days) => {
          let s = NEW_STREAK;
          for (const d of days) {
            if (d === 'buy') {
              const b = buyFreeze(s, 1_000);
              if (b.ok) s = b.state;
            } else s = closeDay(s, d).state;
            expect(s.freezesHeld).toBeGreaterThanOrEqual(0);
            expect(s.freezesHeld).toBeLessThanOrEqual(FREEZE.maxHeld);
            expect(s.best).toBeGreaterThanOrEqual(s.current);
            expect(s.current).toBeGreaterThanOrEqual(0);
          }
        },
      ),
    );
  });
});
