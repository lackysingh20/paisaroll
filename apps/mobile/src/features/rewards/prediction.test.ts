import type { Outbox } from '@/core/outbox';
import { track } from '@/core/telemetry/analytics';
import { createMemoryOutbox } from '@/features/spends/testing/memory-outbox';

import { createPredictionWatcher, unsyncedToday } from './data/prediction';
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

  it('guesses nothing from an entry the server already has (J18)', () => {
    const { outbox, watcher, synced } = setUp();
    const entry = outbox.createEntry({
      type: 'expense',
      amountPaise: 100,
      category: 'food',
      entryDate: '2026-12-10',
      source: 'manual',
    });
    Object.assign(entry, { syncState: 'synced' });
    watcher.check();
    synced({ current: 6, todayLogged: false }, 120);
    expect(mismatches()).toEqual([]);
  });

  describe('a no-spend day after the server has already counted today', () => {
    const LIVE = {
      reason: 'no_spend_day' as const,
      coins: 5,
      state: 'available' as const,
      progress: { done: 2, total: 8 },
    };
    function counted() {
      let clock = NOW;
      const outbox = createMemoryOutbox({ now: () => clock++ });
      const streak: Streak = {
        ...STREAK,
        current: 7,
        todayLogged: true,
        lastLoggedDay: '2026-12-10',
      };
      outbox.saveSnapshot('streak', streak);
      outbox.saveSnapshot('coins', { ...COINS, tasks: [LIVE] });
      const watcher = createPredictionWatcher(outbox, () => NOW);
      watcher.check();
      outbox.markNoSpend('2026-12-10');
      watcher.check();
      const synced = (balance: number) => {
        outbox.saveSnapshot('streak', streak);
        outbox.saveSnapshot('coins', { ...COINS, balance, tasks: [{ ...LIVE, state: 'earned' }] });
        watcher.check();
      };
      return synced;
    }

    it('compares with the same guess as "+N pending": 5 coins, streak unchanged', () => {
      counted()(125);
      expect(mismatches()).toEqual([]);
    });

    it('the server paying nothing for it is a coins mismatch', () => {
      counted()(120);
      expect(mismatches()).toEqual([['sync_prediction_mismatch', { field: 'coins' }]]);
    });
  });
});

describe('unsyncedToday: the "No spend today" mark', () => {
  /** An outbox whose mark for today has synced, while other changes (a goal deposit) still wait. */
  function outboxWith(markState: 'pending' | 'synced' | 'rejected', waiting: number): Outbox {
    const memory = createMemoryOutbox({ now: () => NOW });
    return {
      ...memory,
      listEntries: () => [],
      isNoSpendMarked: () => true,
      noSpendSyncState: () => markState,
      status: () => ({ ...memory.status(), pending: waiting }),
    };
  }

  it('is not unsynced once the mark has synced, though a waiting deposit keeps the outbox busy', () => {
    expect(unsyncedToday(outboxWith('synced', 1), '2026-12-10').noSpendToday).toBe(false);
  });

  it('is unsynced while the mark itself waits', () => {
    expect(unsyncedToday(outboxWith('pending', 1), '2026-12-10').noSpendToday).toBe(true);
  });
});
