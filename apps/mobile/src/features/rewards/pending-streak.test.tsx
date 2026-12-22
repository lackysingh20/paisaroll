import { act, screen, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';
import { resetToastForTests } from '@/features/spends/ui/Toast';

import type { CoinBalance, Streak } from './model/rewards';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
/** 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);

const COINS: CoinBalance = { balance: 120, nextExpiry: null, tasks: [] };
/** The server hasn't counted today yet. */
const NOT_TODAY: Streak = {
  current: 6,
  best: 6,
  freezesHeld: 1,
  todayLogged: false,
  lastLoggedDay: '2026-12-09',
};
const SUMMARY = {
  asOf: new Date(NOW - 60_000).toISOString(),
  cycle: {
    start: '2026-12-01',
    end: '2026-12-31',
    nextSalaryDate: '2027-01-01',
    status: 'open',
    lateEntriesUntil: null,
  },
  balancePaise: 2_000_000,
  balanceUpdatedAt: new Date(NOW - 3_600_000).toISOString(),
  outdated: null,
  billsDuePaise: 0,
  setAsidePaise: 0,
  leftUntilSalaryPaise: 900_000,
  perDayPaise: 40_909,
  daysToSalary: 22,
  spentPaise: 0,
  incomePaise: 0,
  lifestyleLeftPaise: null,
  beyondRollPaise: 0,
};

function serve(streak: Streak) {
  const routes: Record<string, unknown> = {
    'GET /coins': COINS,
    'GET /streak': streak,
    'GET /tracker/summary': SUMMARY,
    'GET /me/moments': { seen: [] },
  };
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const body = routes[`${req.method} ${new URL(req.url).pathname}`];
    if (body === undefined) return new Response(null, { status: 404 });
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
}

let outbox: ReturnType<typeof createMemoryOutbox>;

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  resetMemoryCacheForTests();
  resetToastForTests();
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

const LUNCH = {
  type: 'expense',
  amountPaise: 24_000,
  category: 'food',
  note: 'Lunch',
  entryDate: '2026-12-10',
  source: 'manual',
} as const;
const RESET: Streak = { ...NOT_TODAY, current: 0, lastLoggedDay: '2026-12-10' };

async function openChip() {
  await renderRouter(APP, { initialUrl: '/' });
  return screen.findByTestId('home-streak-open');
}
const clock = () => screen.queryByTestId('home-streak-syncing', { includeHiddenElements: true });

/** A sync that acknowledged everything on the phone: the real outbox then has nothing waiting. */
function allSynced() {
  const status = outbox.status;
  outbox.status = () => ({ ...status(), pending: 0 });
}

// offline-sync.md §10 row 1: "syncing" is only for what the server doesn't have yet (J18).
describe('Home streak chip once today has synced', () => {
  it('a synced entry for the phone’s today, with the server on a later day: the server’s streak', async () => {
    serve(RESET);
    Object.assign(outbox.createEntry(LUNCH), { syncState: 'synced' });
    const chip = await openChip();
    expect(within(chip).getByTestId('home-streak')).toHaveTextContent('Start a streak');
    expect(clock()).toBeNull();
  });

  it('a rejected entry isn’t syncing either', async () => {
    serve(RESET);
    Object.assign(outbox.createEntry(LUNCH), { syncState: 'rejected', rejectCode: 'cycle_closed' });
    const chip = await openChip();
    expect(within(chip).getByTestId('home-streak')).toHaveTextContent('Start a streak');
    expect(clock()).toBeNull();
  });

  it('a synced "No spend today" mark: the server’s streak', async () => {
    serve(RESET);
    outbox.markNoSpend('2026-12-10');
    allSynced();
    const chip = await openChip();
    expect(within(chip).getByTestId('home-streak')).toHaveTextContent('Start a streak');
    expect(clock()).toBeNull();
  });

  it('a mark the server keeps failing on (stuck) is still unsynced', async () => {
    serve(NOT_TODAY);
    outbox.markNoSpend('2026-12-10');
    const status = outbox.status;
    outbox.status = () => ({ ...status(), pending: 0, stuck: 1 });
    const chip = await openChip();
    expect(within(chip).getByTestId('home-streak')).toHaveTextContent('7-day streak');
    expect(clock()).toBeOnTheScreen();
  });

  it('synced while Home is open: keeps the day, from the streak the sync brought back', async () => {
    serve(NOT_TODAY);
    const entry = outbox.createEntry(LUNCH);
    const chip = await openChip();
    expect(within(chip).getByTestId('home-streak')).toHaveTextContent('7-day streak');
    expect(clock()).toBeOnTheScreen();
    await act(async () => {
      Object.assign(entry, { syncState: 'synced' });
      outbox.saveSnapshot('streak', {
        ...NOT_TODAY,
        current: 7,
        todayLogged: true,
        lastLoggedDay: '2026-12-10',
      });
      outbox.markNoSpend('2026-12-01'); // any change tells the screen, as a sync does
    });
    expect(screen.getByTestId('home-streak')).toHaveTextContent('7-day streak');
    expect(clock()).toBeNull();
  });
});
