import { screen, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import type { CoinBalance, Streak } from '@/features/rewards/model/rewards';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';
import { resetToastForTests } from '@/features/spends/ui/Toast';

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

// offline-sync.md §10 row 1 (WS8 request): today's log is on the phone, the server hasn't counted it.
describe('Home streak chip while today is saved on this phone', () => {
  it('a "No spend today" mark: the predicted streak, a syncing mark, and says so', async () => {
    serve(NOT_TODAY);
    outbox.markNoSpend('2026-12-10');
    await renderRouter(APP, { initialUrl: '/' });
    const chip = await screen.findByTestId('home-streak-open');
    expect(within(chip).getByTestId('home-streak')).toHaveTextContent('7-day streak');
    expect(
      within(chip).getByTestId('home-streak-syncing', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    expect(chip).toHaveAccessibleName('7-day streak. Saved on this phone, syncing.');
  });

  it('an entry for today: the same, starting a streak from none', async () => {
    serve({ ...NOT_TODAY, current: 0, lastLoggedDay: null });
    outbox.createEntry({
      type: 'expense',
      amountPaise: 24_000,
      category: 'food',
      note: 'Lunch',
      entryDate: '2026-12-10',
      source: 'manual',
    });
    await renderRouter(APP, { initialUrl: '/' });
    const chip = await screen.findByTestId('home-streak-open');
    expect(within(chip).getByTestId('home-streak')).toHaveTextContent('1-day streak');
    expect(chip).toHaveAccessibleName('1-day streak. Saved on this phone, syncing.');
  });

  it('once the server counts today: its streak, no syncing mark', async () => {
    serve({ ...NOT_TODAY, current: 7, todayLogged: true, lastLoggedDay: '2026-12-10' });
    outbox.markNoSpend('2026-12-10');
    await renderRouter(APP, { initialUrl: '/' });
    const chip = await screen.findByTestId('home-streak-open');
    expect(within(chip).getByTestId('home-streak')).toHaveTextContent('7-day streak');
    expect(
      within(chip).queryByTestId('home-streak-syncing', { includeHiddenElements: true }),
    ).toBeNull();
    expect(chip).toHaveAccessibleName('7-day streak');
  });

  it('nothing on the phone for today: the server streak as it is', async () => {
    serve(NOT_TODAY);
    await renderRouter(APP, { initialUrl: '/' });
    const chip = await screen.findByTestId('home-streak-open');
    expect(within(chip).getByTestId('home-streak')).toHaveTextContent('6-day streak');
    expect(
      within(chip).queryByTestId('home-streak-syncing', { includeHiddenElements: true }),
    ).toBeNull();
  });
});
