import { act, screen, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';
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

const COINS: CoinBalance = {
  balance: 120,
  nextExpiry: { coins: 60, on: '2026-12-31' },
  tasks: [
    { reason: 'streak_week', coins: 20, state: 'in_progress', progress: { done: 5, total: 7 } },
    { reason: 'tracker_setup', coins: 50, state: 'earned', progress: null },
    { reason: 'first_goal', coins: 25, state: 'available', progress: null },
  ],
};
const STREAK: Streak = {
  current: 6,
  best: 6,
  freezesHeld: 1,
  todayLogged: true,
  lastLoggedDay: '2026-12-10',
};
const BADGES = {
  badges: [
    { badge: 'streak_7', earnedAt: '2026-11-12T06:00:00Z' },
    { badge: 'goal_achiever', earnedAt: null },
    { badge: 'no_spend_hero', earnedAt: null },
    { badge: 'saver_10k', earnedAt: null },
    { badge: 'a_grade', earnedAt: null },
    { badge: 'squad_builder', earnedAt: null },
  ],
};
type Reply =
  | { status: number; body?: unknown }
  | 'network'
  | ((req: Request) => Promise<{ status: number; body?: unknown }>);

let sent: { path: string; body: unknown; key: string | null }[];

function serve(routes: Record<string, Reply>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const url = new URL(req.url);
    const key = `${req.method} ${url.pathname}`;
    if (req.method !== 'GET') {
      const text = await req.clone().text();
      sent.push({
        path: key,
        body: text ? JSON.parse(text) : null,
        key: req.headers.get('idempotency-key'),
      });
    }
    let reply = routes[key];
    if (reply === 'network') throw new TransportError('network');
    if (typeof reply === 'function') reply = await reply(req);
    if (!reply) return new Response(null, { status: 404 });
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { 'content-type': 'application/json' },
    });
  });
}

const BASE: Record<string, Reply> = {
  'GET /coins': { status: 200, body: COINS },
  'GET /streak': { status: 200, body: STREAK },
  'GET /badges': { status: 200, body: BADGES },
};

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  sent = [];
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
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
let outbox: ReturnType<typeof createMemoryOutbox>;
beforeEach(() => {
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
});

const NOT_TODAY: Streak = { ...STREAK, todayLogged: false, lastLoggedDay: '2026-12-09' };

// PRD §9.2 balance card, components.md §25, offline-sync.md §10.
describe('"+N pending" on P-Rewards', () => {
  it('shows the server’s held coins beside the balance, never in it', async () => {
    serve({ ...BASE, 'GET /coins': { status: 200, body: { ...COINS, pendingCoins: 100 } } });
    await renderRouter(APP, { initialUrl: '/rewards' });
    const balance = await screen.findByTestId('rewards-balance');
    expect(within(balance).getByText('120 coins')).toBeOnTheScreen();
    expect(within(balance).getByTestId('rewards-pending')).toHaveTextContent('+100 pending');
  });

  it('adds the phone’s guess for today’s unsynced "No spend today"', async () => {
    serve({ ...BASE, 'GET /streak': { status: 200, body: NOT_TODAY } });
    outbox.markNoSpend('2026-12-10');
    await renderRouter(APP, { initialUrl: '/rewards' });
    // 7th day of the streak (+20) and the no-spend day (+5).
    expect(await screen.findByTestId('rewards-pending')).toHaveTextContent('+25 pending');
  });

  it('shows nothing pending when the server has everything', async () => {
    serve(BASE);
    outbox.markNoSpend('2026-12-10');
    await renderRouter(APP, { initialUrl: '/rewards' });
    await screen.findByTestId('rewards-balance');
    expect(screen.queryByTestId('rewards-pending')).toBeNull();
  });
});

describe('Home coin pill (PRD §6.2 row 2)', () => {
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

  it('shows "+N pending" as P-Rewards does, and reads it', async () => {
    serve({
      ...BASE,
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /coins': { status: 200, body: { ...COINS, pendingCoins: 100 } },
      'GET /streak': { status: 200, body: NOT_TODAY },
      'GET /me/moments': { status: 200, body: { seen: [] } },
    });
    outbox.markNoSpend('2026-12-10');
    await renderRouter(APP, { initialUrl: '/' });
    const pill = await screen.findByTestId('home-coins-open');
    expect(within(pill).getByText('120 coins')).toBeOnTheScreen();
    expect(within(pill).getByTestId('home-coins-pending')).toHaveTextContent('+125 pending');
    expect(pill).toHaveAccessibleName('120 coins, 125 pending. Opens rewards.');
  });

  it('without pending coins: the balance only', async () => {
    serve({
      ...BASE,
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /me/moments': { status: 200, body: { seen: [] } },
    });
    await renderRouter(APP, { initialUrl: '/' });
    const pill = await screen.findByTestId('home-coins-open');
    expect(within(pill).queryByTestId('home-coins-pending')).toBeNull();
    expect(pill).toHaveAccessibleName('120 coins. Opens rewards.');
  });
});

describe('sync_prediction_mismatch while Home is open (offline-sync.md §10)', () => {
  it('counts a guess the server disagrees with after a sync', async () => {
    const track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
    serve({
      ...BASE,
      'GET /streak': { status: 200, body: NOT_TODAY },
      'GET /me/moments': { status: 200, body: { seen: [] } },
    });
    outbox.saveSnapshot('streak', NOT_TODAY);
    outbox.saveSnapshot('coins', COINS);
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-coins-open');
    await act(async () => outbox.markNoSpend('2026-12-10'));
    // The push's authoritative values, a moment later: a broken run the phone didn't foresee.
    jest.advanceTimersByTime(1_000);
    outbox.saveSnapshot('streak', { ...NOT_TODAY, current: 1, todayLogged: true });
    outbox.saveSnapshot('coins', { ...COINS, balance: 125 });
    await act(async () =>
      outbox.createEntry({
        type: 'expense',
        amountPaise: 100,
        category: 'food',
        entryDate: '2026-12-09',
        source: 'manual',
      }),
    );
    expect(track.mock.calls.filter(([name]) => name === 'sync_prediction_mismatch')).toEqual([
      ['sync_prediction_mismatch', { field: 'coins' }],
      ['sync_prediction_mismatch', { field: 'streak' }],
    ]);
    track.mockRestore();
  });
});

// offline-sync.md §10 row 2: only what the server doesn't have yet is pending (J18), as the streak.
describe('"+N pending" once today has synced', () => {
  const LUNCH = {
    type: 'expense',
    amountPaise: 24_000,
    category: 'food',
    entryDate: '2026-12-10',
    source: 'manual',
  } as const;
  /** The phone's date is ahead: the server is still on 9 Dec, so it hasn't counted "today". */
  const BEHIND: Record<string, Reply> = {
    ...BASE,
    'GET /streak': { status: 200, body: NOT_TODAY },
  };
  const openRewards = async () => {
    await renderRouter(APP, { initialUrl: '/rewards' });
    await screen.findByTestId('rewards-balance');
  };
  const pending = () => screen.queryByTestId('rewards-pending');

  it('an unsynced entry counts: the 7th day of the streak', async () => {
    serve(BEHIND);
    outbox.createEntry(LUNCH);
    await openRewards();
    expect(pending()).toHaveTextContent('+20 pending');
  });

  it.each(['synced', 'rejected'] as const)('a %s entry does not', async (syncState) => {
    serve(BEHIND);
    Object.assign(outbox.createEntry(LUNCH), { syncState });
    await openRewards();
    expect(pending()).toBeNull();
  });

  it('a synced "No spend today" mark does not', async () => {
    serve(BEHIND);
    outbox.markNoSpend('2026-12-10');
    const status = outbox.status;
    outbox.status = () => ({ ...status(), pending: 0 });
    await openRewards();
    expect(pending()).toBeNull();
  });

  it('synced while open: what the sync brought back, even with another change waiting', async () => {
    const task = { reason: 'no_spend_day', coins: 5, progress: { done: 2, total: 8 } } as const;
    serve({
      ...BEHIND,
      'GET /coins': {
        status: 200,
        body: { ...COINS, tasks: [{ ...task, state: 'available' }] },
      },
    });
    outbox.markNoSpend('2026-12-10');
    await openRewards();
    expect(pending()).toHaveTextContent('+25 pending');
    await act(async () => {
      outbox.saveSnapshot('streak', { ...STREAK, current: 7 });
      outbox.saveSnapshot('coins', {
        ...COINS,
        balance: 125,
        pendingCoins: 100,
        tasks: [{ ...task, state: 'earned' }],
      });
      outbox.createEntry({ ...LUNCH, entryDate: '2026-12-09' });
    });
    expect(pending()).toHaveTextContent('+100 pending');
  });
});
