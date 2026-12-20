/**
 * Counts where the phone's guess for today's coins and streak (offline-sync.md §10) differs from
 * the server's values after a sync, as `sync_prediction_mismatch`: which value only, never the
 * values. The guess is kept from the last change before the sync; WS3's sync saves the server's
 * `authoritative` streak and coins as snapshots after each push, which ends the guess.
 * PROPOSED: the coin guess is checked against the balance change across that push, so another
 * award in the same push (rare) counts as a mismatch too.
 */
import { useEffect } from 'react';

import { useOutbox, type Outbox } from '@/core/outbox';
import { track } from '@/core/telemetry/analytics';
import { istToday } from '@/features/spends/model/dates';

import { predictionMismatches, predictToday, type TodayGuess } from '../model/pending';
import type { CoinBalance, Streak } from '../model/rewards';

export function createPredictionWatcher(outbox: Outbox, now: () => number = Date.now) {
  let base: { key: string; streak: Streak; coins: CoinBalance } | undefined;
  let guess: { day: string; value: TodayGuess } | undefined;

  function check() {
    const streak = outbox.snapshot<Streak>('streak');
    const coins = outbox.snapshot<CoinBalance>('coins');
    if (!streak || !coins) return;
    const key = `${streak.fetchedAt}:${coins.fetchedAt}`;
    const today = istToday(now());
    if (base && key !== base.key && guess?.day === today) {
      for (const field of predictionMismatches({
        guess: guess.value,
        coinsBefore: base.coins.balance,
        coinsAfter: coins.value.balance,
        streakAfter: streak.value.current,
      }))
        track('sync_prediction_mismatch', { field });
    }
    if (!base || key !== base.key) {
      base = { key, streak: streak.value, coins: coins.value };
      guess = undefined;
    }
    const loggedToday = outbox.listEntries({ from: today, to: today }).length > 0;
    const noSpendToday = outbox.isNoSpendMarked(today);
    guess =
      !base.streak.todayLogged && (loggedToday || noSpendToday)
        ? { day: today, value: predictToday({ streak: base.streak, loggedToday, noSpendToday }) }
        : undefined;
  }

  return { check };
}

const watching = new Map<Outbox, { users: number; stop: () => void }>();

/** Watch while any screen with the coin pill or balance is mounted; one watcher per outbox. */
export function useWatchPredictions() {
  const outbox = useOutbox();
  useEffect(() => {
    if (!outbox) return;
    let entry = watching.get(outbox);
    if (!entry) {
      const watcher = createPredictionWatcher(outbox);
      watcher.check();
      entry = { users: 0, stop: outbox.subscribe(watcher.check) };
      watching.set(outbox, entry);
    }
    entry.users += 1;
    return () => {
      const current = watching.get(outbox);
      if (!current) return;
      current.users -= 1;
      if (current.users === 0) {
        current.stop();
        watching.delete(outbox);
      }
    };
  }, [outbox]);
}
