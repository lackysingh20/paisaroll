/**
 * "+N pending" coins and the streak while today's log hasn't synced (offline-sync.md §10). The
 * phone guesses with the engine's rules and the 200-a-day habit cap; the server's values replace
 * the guess after sync. PROPOSED: only today is guessed (an entry or a "No spend today" mark the
 * server hasn't counted yet), and a freeze or a broken run isn't (the server decides those).
 */
import { closeDay, COIN_RULES, HABIT_DAILY_CAP } from '@paisaroll/engine';

import { predictedPending, type CoinTask, type Streak } from './rewards';

export interface TodayGuess {
  coins: number;
  streak: number;
}

export function predictToday(x: {
  streak: Pick<Streak, 'current' | 'best' | 'freezesHeld' | 'todayLogged'>;
  /** The phone has an entry dated today. */
  loggedToday: boolean;
  /** The phone has a "No spend today" mark for today. */
  noSpendToday: boolean;
}): TodayGuess {
  const { streak } = x;
  if (streak.todayLogged || !(x.loggedToday || x.noSpendToday))
    return { coins: 0, streak: streak.current };
  const day = closeDay(streak, true);
  const coins =
    (day.weekCompleted ? COIN_RULES.streak_week.coins : 0) +
    (x.noSpendToday ? COIN_RULES.no_spend_day.coins : 0);
  return { coins: Math.min(coins, HABIT_DAILY_CAP), streak: day.state.current };
}

/**
 * The phone's guess for today, shared by "+N pending" and `sync_prediction_mismatch`. Once the
 * server counts today as logged, only today's "No spend today" coins can still be owed, read from
 * the server's task (`predictedPending`); before that, the engine's guess for the day.
 */
export function guessToday(x: {
  streak: Pick<Streak, 'current' | 'best' | 'freezesHeld' | 'todayLogged'>;
  tasks: readonly CoinTask[];
  /** The phone has an entry dated today. */
  loggedToday: boolean;
  /** The phone has a spend dated today. */
  spentToday: boolean;
  noSpendToday: boolean;
}): TodayGuess {
  if (!x.streak.todayLogged) return predictToday(x);
  return {
    coins: predictedPending({
      tasks: x.tasks,
      noSpendToday: x.noSpendToday,
      spentToday: x.spentToday,
    }),
    streak: x.streak.current,
  };
}

/** The server's held coins (referrals under review) plus the phone's guess; never in the balance. */
export function pendingCoins(serverPending: number | undefined, guessed: number): number {
  return (serverPending ?? 0) + guessed;
}

export type PredictedField = 'coins' | 'streak';

/** Which of the phone's guesses the server's values after a sync disagree with. */
export function predictionMismatches(x: {
  guess: TodayGuess;
  coinsBefore: number;
  coinsAfter: number;
  streakAfter: number;
}): PredictedField[] {
  const out: PredictedField[] = [];
  if (x.coinsAfter - x.coinsBefore !== x.guess.coins) out.push('coins');
  if (x.streakAfter !== x.guess.streak) out.push('streak');
  return out;
}
