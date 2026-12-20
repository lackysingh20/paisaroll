import { track } from '@/core/telemetry/analytics';
import { createMemoryOutbox } from '@/features/spends/testing/memory-outbox';

import { createPredictionWatcher } from './data/prediction';
import type { CoinBalance, Streak } from './model/rewards';

jest.mock('@/core/telemetry/analytics', () => ({ track: jest.fn() }));

/** 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const STREAK: Streak = {
  current: 6,
  best: 6,
  freezesHeld: 0,
  todayLogged: false,
  lastLoggedDay: '2026-12-09',
};
const COINS: CoinBalance = { balance: 120, nextExpiry: null, tasks: [] };

function setUp() {
  let clock = NOW;
  const outbox = createMemoryOutbox({ now: () => clock++ });
  outbox.saveSnapshot('streak', STREAK);
  outbox.saveSnapshot('coins', COINS);
  const watcher = createPredictionWatcher(outbox, () => NOW);
  watcher.check();
  /** What WS3's sync does after a push: save the server's values, then notify. */
  const synced = (streak: Partial<Streak>, balance: number) => {
    outbox.saveSnapshot('streak', { ...STREAK, todayLogged: true, ...streak });
    outbox.saveSnapshot('coins', { ...COINS, balance });
    watcher.check();
  };
  return { outbox, watcher, synced };
}

const mismatches = () =>
  (track as jest.Mock).mock.calls.filter(([name]) => name === 'sync_prediction_mismatch');

beforeEach(() => (track as jest.Mock).mockClear());

describe('sync_prediction_mismatch (offline-sync.md §10)', () => {
  it('sends nothing when the server agrees with the guess', () => {
    const { outbox, watcher, synced } = setUp();
    outbox.markNoSpend('2026-12-10');
    watcher.check();
    synced({ current: 7 }, 145);
    expect(mismatches()).toEqual([]);
  });

  it('sends one event per value that differs, with no values in it', () => {
    const { outbox, watcher, synced } = setUp();
    outbox.markNoSpend('2026-12-10');
    watcher.check();
    synced({ current: 1 }, 125);
    expect(mismatches()).toEqual([
      ['sync_prediction_mismatch', { field: 'coins' }],
      ['sync_prediction_mismatch', { field: 'streak' }],
    ]);
  });

  it('compares once per sync, and not when the phone guessed nothing', () => {
    const { outbox, watcher, synced } = setUp();
    synced({ current: 9 }, 500);
    expect(mismatches()).toEqual([]);
    outbox.createEntry({
      type: 'expense',
      amountPaise: 100,
      category: 'food',
      entryDate: '2026-12-10',
      source: 'manual',
    });
    watcher.check();
    // The server already had today, so there was nothing to guess.
    synced({ current: 3 }, 0);
    watcher.check();
    expect(mismatches()).toEqual([]);
  });
});
