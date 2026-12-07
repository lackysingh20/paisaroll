/**
 * Logging streak with a coin-bought freeze (D6). Strict daily streak: a day counts when it has at
 * least one entry. A missed day uses a held freeze automatically; with none left the streak breaks,
 * and there is no repair. Freezes cost coins only and are never sold for money.
 */

/** D6 (decided): 50 coins each, hold at most 2. */
export const FREEZE = { costCoins: 50, maxHeld: 2 } as const;

/** The weekly streak reward is earned on every 7th streak day (SH §13.3). */
export const STREAK_WEEK_DAYS = 7;

export interface StreakState {
  current: number;
  best: number;
  freezesHeld: number;
}

export const NEW_STREAK: StreakState = { current: 0, best: 0, freezesHeld: 0 };

export type DayOutcome = 'extended' | 'frozen' | 'broken' | 'idle';

/** Close a day: called once per local day, after midnight, with whether the day had an entry. */
export function closeDay(
  s: StreakState,
  active: boolean,
): { state: StreakState; outcome: DayOutcome; weekCompleted: boolean } {
  if (active) {
    const current = s.current + 1;
    return {
      state: { ...s, current, best: Math.max(s.best, current) },
      outcome: 'extended',
      weekCompleted: current % STREAK_WEEK_DAYS === 0,
    };
  }
  if (s.current === 0) return { state: s, outcome: 'idle', weekCompleted: false };
  if (s.freezesHeld > 0)
    return {
      state: { ...s, freezesHeld: s.freezesHeld - 1 },
      outcome: 'frozen',
      weekCompleted: false,
    };
  return { state: { ...s, current: 0 }, outcome: 'broken', weekCompleted: false };
}

/** Buy a freeze with coins. The caller records the coin spend in the ledger. */
export function buyFreeze(
  s: StreakState,
  coinsAvailable: number,
):
  | { ok: true; state: StreakState; coins: number }
  | { ok: false; reason: 'max_held' | 'insufficient_coins' } {
  if (s.freezesHeld >= FREEZE.maxHeld) return { ok: false, reason: 'max_held' };
  if (coinsAvailable < FREEZE.costCoins) return { ok: false, reason: 'insufficient_coins' };
  return { ok: true, state: { ...s, freezesHeld: s.freezesHeld + 1 }, coins: FREEZE.costCoins };
}
