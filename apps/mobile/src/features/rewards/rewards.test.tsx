import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';
import { artIn } from '@/features/art/testing/art-in';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';
import { resetToastForTests } from '@/features/spends/ui/Toast';

import type { CoinBalance, CoinEntry, Streak, Theme } from './model/rewards';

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
const THEMES: Theme[] = [
  { theme: 'classic', priceCoins: 0, owned: true, selected: true },
  { theme: 'sunset', priceCoins: 50, owned: false, selected: false },
  { theme: 'royal_night', priceCoins: 100, owned: true, selected: false },
];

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

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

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

describe('P-Rewards (PRD §9.2)', () => {
  it('shows coins with the next expiry, the streak, earn tasks, badges and DIS-8', async () => {
    serve(BASE);
    await renderRouter(APP, { initialUrl: '/rewards' });
    const balance = await screen.findByTestId('rewards-balance');
    expect(within(balance).getByText('120 coins')).toBeOnTheScreen();
    expect(within(balance).getByText('60 coins expire on 31 Dec')).toBeOnTheScreen();

    const streak = screen.getByTestId('rewards-streak');
    expect(within(streak).getByText('6-day streak')).toBeOnTheScreen();
    expect(within(streak).getByText('1 streak freeze ready')).toBeOnTheScreen();

    expect(within(screen.getByTestId('rewards-task-streak_week')).getByText('2 days left'));
    expect(within(screen.getByTestId('rewards-task-tracker_setup')).getByText('Earned 50'));
    expect(within(screen.getByTestId('rewards-task-first_goal')).getByText('+25 coins'));

    expect(screen.getByTestId('rewards-badge-streak_7')).toHaveAccessibleName(
      '7-Day Streak badge, earned 12 November',
    );
    expect(screen.getByTestId('rewards-badge-no_spend_hero')).toHaveAccessibleName(
      'No-Spend Hero badge, locked. Mark 8 no-spend days in a cycle to earn it.',
    );
    expect(screen.getByText(/Coins have no cash value/)).toBeOnTheScreen();
    // Coins are never shown as rupees (PRD §9.10 criterion 9); the ₹10K Saver badge name is not coins.
    expect(within(balance).queryByText(/₹/)).toBeNull();
  });

  it('All ways to earn lists every earn rule', async () => {
    serve(BASE);
    await renderRouter(APP, { initialUrl: '/rewards' });
    await user().press(await screen.findByTestId('rewards-all-ways'));
    expect(within(screen.getByTestId('rewards-way-goal_achieved')).getByText('+250 coins'));
    expect(screen.getByTestId('rewards-way-referral')).toBeOnTheScreen();
  });

  it('use coins: an affordable freeze shows Use, otherwise how many more coins, calmly', async () => {
    serve({ ...BASE, 'GET /coins': { status: 200, body: { ...COINS, balance: 30 } } });
    await renderRouter(APP, { initialUrl: '/rewards' });
    expect(await screen.findByText('20 more coins needed')).toBeOnTheScreen();
    expect(screen.queryByTestId('rewards-use-freeze')).toBeNull();
  });

  it('opens the freeze sheet, how streaks work, a badge, history and themes', async () => {
    serve(BASE);
    const { getByTestId } = await renderRouter(APP, { initialUrl: '/rewards' });
    await user().press(await screen.findByTestId('rewards-use-freeze'));
    await waitFor(() => expect(screen).toHavePathname('/rewards/freeze'));
    await user().press(screen.getByTestId('rewards-freeze-cancel'));
    await waitFor(() => expect(screen).toHavePathname('/rewards'));

    await user().press(getByTestId('rewards-how-streaks'));
    await waitFor(() => expect(screen).toHavePathname('/rewards/streak'));
    await user().press(screen.getByTestId('rewards-streak-close'));

    await user().press(await screen.findByTestId('rewards-badge-saver_10k'));
    await waitFor(() => expect(screen).toHavePathname('/rewards/badge/saver_10k'));
    await user().press(screen.getByTestId('rewards-badge-close'));

    await user().press(await screen.findByTestId('rewards-open-history'));
    await waitFor(() => expect(screen).toHavePathname('/rewards/history'));
  });

  it('Invite friends opens P-Referral', async () => {
    serve(BASE);
    await renderRouter(APP, { initialUrl: '/rewards' });
    const row = await screen.findByTestId('rewards-open-invite');
    expect(row).toHaveAccessibleName('Invite friends');
    await user().press(row);
    await waitFor(() => expect(screen).toHavePathname('/invite'));
    expect(screen).toHaveSearchParams({ from: 'rewards' });
  });

  it('offline with nothing saved: says so with a retry', async () => {
    serve({ 'GET /coins': 'network', 'GET /streak': 'network', 'GET /badges': 'network' });
    await renderRouter(APP, { initialUrl: '/rewards' });
    expect(
      await screen.findByText('You’re offline. Connect to the internet to see your rewards.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('rewards-retry')).toBeOnTheScreen();
  });
});

describe('P-Rewards "+N pending" (PRD §9.2; offline-sync §10)', () => {
  const NO_SPEND = {
    reason: 'no_spend_day' as const,
    coins: 5,
    state: 'available' as const,
    progress: { done: 2, total: 8 },
  };

  it('nothing pending: no pending line', async () => {
    serve(BASE);
    await renderRouter(APP, { initialUrl: '/rewards' });
    const balance = await screen.findByTestId('rewards-balance');
    expect(within(balance).queryByText(/pending/)).toBeNull();
  });

  it('held referral coins from the server, never added to the balance', async () => {
    serve({ ...BASE, 'GET /coins': { status: 200, body: { ...COINS, pendingCoins: 100 } } });
    await renderRouter(APP, { initialUrl: '/rewards' });
    const balance = await screen.findByTestId('rewards-balance');
    expect(within(balance).getByText('120 coins')).toBeOnTheScreen();
    const pending = within(balance).getByTestId('rewards-pending');
    expect(pending).toHaveTextContent('+100 pending');
    expect(pending).toHaveAccessibleName('100 coins pending. They aren’t in your balance yet.');
  });

  it('adds the phone’s own prediction: today’s "No spend today" coins until the server pays', async () => {
    const outbox = createMemoryOutbox({ now: () => Date.now() });
    resetEntriesOutboxForTests(outbox);
    outbox.markNoSpend('2026-12-10');
    serve({
      ...BASE,
      'GET /coins': {
        status: 200,
        body: { ...COINS, tasks: [...COINS.tasks, NO_SPEND], pendingCoins: 100 },
      },
    });
    await renderRouter(APP, { initialUrl: '/rewards' });
    const balance = await screen.findByTestId('rewards-balance');
    expect(within(balance).getByTestId('rewards-pending')).toHaveTextContent('+105 pending');
    expect(within(balance).getByText('120 coins')).toBeOnTheScreen();
  });

  it('once the server has paid today’s no-spend coins, the prediction goes', async () => {
    const outbox = createMemoryOutbox({ now: () => Date.now() });
    resetEntriesOutboxForTests(outbox);
    outbox.markNoSpend('2026-12-10');
    serve({
      ...BASE,
      'GET /coins': {
        status: 200,
        body: { ...COINS, balance: 125, tasks: [{ ...NO_SPEND, state: 'earned' }] },
      },
    });
    await renderRouter(APP, { initialUrl: '/rewards' });
    const balance = await screen.findByTestId('rewards-balance');
    expect(within(balance).getByText('125 coins')).toBeOnTheScreen();
    expect(within(balance).queryByTestId('rewards-pending')).toBeNull();
  });
});

describe('P-FreezeSheet (PRD §9.5)', () => {
  it('buys a freeze with coins and an idempotency key, then says how many are ready', async () => {
    serve({
      ...BASE,
      'POST /streak/freezes': {
        status: 200,
        body: { streak: { ...STREAK, freezesHeld: 2 }, coins: { ...COINS, balance: 70 } },
      },
    });
    await renderRouter(APP, { initialUrl: '/rewards' });
    await user().press(await screen.findByTestId('rewards-use-freeze'));
    expect(await screen.findByText('Use 50 coins for a streak freeze?')).toBeOnTheScreen();
    expect(screen.getByText('It covers one missed day.')).toBeOnTheScreen();
    await user().press(screen.getByTestId('rewards-freeze-confirm'));
    await waitFor(() => expect(screen).toHavePathname('/rewards'));
    expect(sent).toHaveLength(1);
    expect(sent[0]?.path).toBe('POST /streak/freezes');
    expect(sent[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByText('You have 2 streak freezes ready.')).toBeOnTheScreen();
  });

  it('2 freezes held: blocked with the reason, before any call', async () => {
    serve({ ...BASE, 'GET /streak': { status: 200, body: { ...STREAK, freezesHeld: 2 } } });
    await renderRouter(APP, { initialUrl: '/rewards/freeze' });
    expect(await screen.findByText('You already have 2 freezes')).toBeOnTheScreen();
    expect(screen.getByTestId('rewards-freeze-confirm')).toBeDisabled();
  });

  it('not enough coins: says how many are needed and how many the user has', async () => {
    serve({ ...BASE, 'GET /coins': { status: 200, body: { ...COINS, balance: 30 } } });
    await renderRouter(APP, { initialUrl: '/rewards/freeze' });
    expect(await screen.findByText('You need 50 coins. You have 30.')).toBeOnTheScreen();
    expect(screen.getByTestId('rewards-freeze-confirm')).toBeDisabled();
  });

  it('server says insufficient coins: shows the same reason and keeps the sheet open', async () => {
    serve({
      ...BASE,
      'POST /streak/freezes': {
        status: 409,
        body: {
          error: { code: 'insufficient_coins', message: 'Not enough coins.', requestId: 'r' },
        },
      },
    });
    await renderRouter(APP, { initialUrl: '/rewards/freeze' });
    await user().press(await screen.findByTestId('rewards-freeze-confirm'));
    expect(await screen.findByText('You need 50 coins. You have 120.')).toBeOnTheScreen();
    expect(screen).toHavePathname('/rewards/freeze');
  });

  it('offline: buying needs internet', async () => {
    serve({ ...BASE, 'POST /streak/freezes': 'network' });
    await renderRouter(APP, { initialUrl: '/rewards/freeze' });
    await user().press(await screen.findByTestId('rewards-freeze-confirm'));
    expect(await screen.findByText('Needs internet')).toBeOnTheScreen();
  });

  it.each([
    ['max_freezes_held', { status: 409, code: 'max_freezes_held' }, 'max_held'],
    ['insufficient_coins', { status: 409, code: 'insufficient_coins' }, 'insufficient_coins'],
    ['network', 'network', 'offline'],
  ] as const)(
    'a failed purchase (%s) tracks freeze_purchase_failed with the events.md reason',
    async (_name, failure, reason) => {
      const track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
      serve({
        ...BASE,
        'POST /streak/freezes':
          failure === 'network'
            ? 'network'
            : {
                status: failure.status,
                body: { error: { code: failure.code, message: 'No.', requestId: 'r' } },
              },
      });
      try {
        await renderRouter(APP, { initialUrl: '/rewards/freeze' });
        await user().press(await screen.findByTestId('rewards-freeze-confirm'));
        await waitFor(() =>
          expect(track.mock.calls.filter(([name]) => name === 'freeze_purchase_failed')).toEqual([
            ['freeze_purchase_failed', { reason }],
          ]),
        );
      } finally {
        track.mockRestore();
      }
    },
  );
});

describe('P-StreakSheet (PRD §9.5)', () => {
  it('explains the rules in words, shows freezes held and offers a freeze', async () => {
    serve(BASE);
    await renderRouter(APP, { initialUrl: '/rewards/streak' });
    expect(await screen.findByText('How streaks work')).toBeOnTheScreen();
    expect(
      screen.getByText('A streak freeze costs 50 coins and covers one missed day.'),
    ).toBeOnTheScreen();
    expect(await screen.findByText('1 streak freeze ready')).toBeOnTheScreen();
    await user().press(screen.getByTestId('rewards-streak-get-freeze'));
    await waitFor(() => expect(screen).toHavePathname('/rewards/freeze'));
  });
});

describe('P-BadgeSheet (PRD §9.7)', () => {
  it('earned: name, how it was earned and the date', async () => {
    serve(BASE);
    await renderRouter(APP, { initialUrl: '/rewards/badge/streak_7' });
    expect(await screen.findByText('7-Day Streak')).toBeOnTheScreen();
    expect(screen.getByText('Log 7 days in a row.')).toBeOnTheScreen();
    expect(screen.getByText('Earned 12 Nov')).toBeOnTheScreen();
  });

  it('locked: says Locked and how to earn it', async () => {
    serve(BASE);
    await renderRouter(APP, { initialUrl: '/rewards/badge/a_grade' });
    expect(await screen.findByText('A Grade')).toBeOnTheScreen();
    expect(screen.getByText('Locked')).toBeOnTheScreen();
    expect(screen.getByText('Get an A on your report card.')).toBeOnTheScreen();
  });
});

describe('P-CoinHistory (PRD §9.3)', () => {
  const ENTRIES: CoinEntry[] = [
    {
      id: '0193a1b2-0000-7000-8000-000000000002',
      type: 'spend',
      reason: 'streak_freeze',
      coins: -50,
      on: '2026-12-09',
      expiresOn: null,
      detail: null,
    },
    {
      id: '0193a1b2-0000-7000-8000-000000000001',
      type: 'earn',
      reason: 'tracker_setup',
      coins: 50,
      on: '2026-11-02',
      expiresOn: '2027-11-02',
      detail: null,
    },
    {
      id: '0193a1b2-0000-7000-8000-000000000003',
      type: 'reverse',
      reason: 'reversal',
      coins: -25,
      on: '2025-10-01',
      expiresOn: null,
      detail: 'goal_deleted',
    },
  ];

  it('lists entries newest first with type, reason in words, coins and date; then more', async () => {
    serve({
      'GET /coins/history': async (req) =>
        new URL(req.url).searchParams.get('cursor') === 'c2'
          ? { status: 200, body: { entries: [ENTRIES[2]], nextCursor: null } }
          : { status: 200, body: { entries: ENTRIES.slice(0, 2), nextCursor: 'c2' } },
    });
    await renderRouter(APP, { initialUrl: '/rewards/history' });
    const used = await screen.findByTestId(`rewards-history-${ENTRIES[0]!.id}`);
    expect(used).toHaveAccessibleName('Used, Streak freeze, −50 coins, 9 December');
    expect(screen.getByTestId(`rewards-history-${ENTRIES[1]!.id}`)).toHaveAccessibleName(
      'Earned, Finish tracker setup, +50 coins, 2 November',
    );
    await user().press(screen.getByTestId('rewards-history-more'));
    expect(await screen.findByTestId(`rewards-history-${ENTRIES[2]!.id}`)).toHaveAccessibleName(
      'Taken back, Goal deleted, −25 coins, 1 October 2025',
    );
    expect(screen.queryByTestId('rewards-history-more')).toBeNull();
    expect(screen.getByText(/Coins have no cash value/)).toBeOnTheScreen();
  });

  it('held referral coins come first, labelled pending with the expected date, no friend named', async () => {
    serve({
      'GET /coins/history': {
        status: 200,
        body: { entries: ENTRIES.slice(0, 1), nextCursor: null },
      },
      'GET /coins/pending': {
        status: 200,
        body: {
          items: [
            {
              id: '0193a1b2-0000-7000-8000-0000000000aa',
              reason: 'referral',
              coins: 50,
              heldOn: '2026-12-08',
              expectedOn: '2026-12-15',
            },
          ],
        },
      },
    });
    await renderRouter(APP, { initialUrl: '/rewards/history' });
    const held = await screen.findByTestId(
      'rewards-history-pending-0193a1b2-0000-7000-8000-0000000000aa',
    );
    expect(held).toHaveAccessibleName(
      'Pending, A friend sets up PaisaRoll with your code, +50 coins, expected 15 December',
    );
    const rows = screen.getAllByTestId(/^rewards-history-(pending-)?0193/);
    expect(rows[0]).toBe(held);
    expect(rows[1]).toBe(screen.getByTestId(`rewards-history-${ENTRIES[0]!.id}`));
  });

  it('held coins still show when nothing is in the ledger yet', async () => {
    serve({
      'GET /coins/history': { status: 200, body: { entries: [], nextCursor: null } },
      'GET /coins/pending': {
        status: 200,
        body: {
          items: [
            {
              id: '0193a1b2-0000-7000-8000-0000000000ab',
              reason: 'referral',
              coins: 50,
              heldOn: '2026-12-09',
              expectedOn: '2026-12-16',
            },
          ],
        },
      },
    });
    await renderRouter(APP, { initialUrl: '/rewards/history' });
    expect(
      await screen.findByTestId('rewards-history-pending-0193a1b2-0000-7000-8000-0000000000ab'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('No coins yet')).toBeNull();
  });

  it('empty: explains what will show here', async () => {
    serve({ 'GET /coins/history': { status: 200, body: { entries: [], nextCursor: null } } });
    await renderRouter(APP, { initialUrl: '/rewards/history' });
    expect(await screen.findByText('No coins yet')).toBeOnTheScreen();
  });
});

describe('P-Themes (PRD §9.4)', () => {
  const routes = (balance: number): Record<string, Reply> => ({
    'GET /themes': { status: 200, body: { themes: THEMES } },
    'GET /coins': { status: 200, body: { ...COINS, balance } },
  });

  it('shows each theme as free, in use, yours or its price', async () => {
    serve(routes(120));
    await renderRouter(APP, { initialUrl: '/rewards/themes' });
    expect(await screen.findByTestId('rewards-theme-classic')).toHaveAccessibleName(
      'Classic, In use',
    );
    expect(screen.getByTestId('rewards-theme-sunset')).toHaveAccessibleName('Sunset, 50 coins');
    expect(screen.getByTestId('rewards-theme-royal_night')).toHaveAccessibleName(
      'Royal night, Yours',
    );
  });

  it('buy goes through a ConfirmSheet and sends an idempotency key', async () => {
    serve({
      ...routes(120),
      'POST /themes/sunset/purchase': {
        status: 200,
        body: {
          themes: THEMES.map((t) => (t.theme === 'sunset' ? { ...t, owned: true } : t)),
          coins: { ...COINS, balance: 70 },
        },
      },
    });
    await renderRouter(APP, { initialUrl: '/rewards/themes' });
    await user().press(await screen.findByTestId('rewards-theme-buy-sunset'));
    expect(await screen.findByText('Use 50 coins for Sunset?')).toBeOnTheScreen();
    await user().press(screen.getByTestId('rewards-theme-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('rewards-theme-sunset')).toHaveAccessibleName('Sunset, Yours'),
    );
    expect(sent[0]?.path).toBe('POST /themes/sunset/purchase');
    expect(sent[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('use an owned theme', async () => {
    serve({
      ...routes(120),
      'PUT /themes/selected': {
        status: 200,
        body: {
          themes: THEMES.map((t) => ({ ...t, selected: t.theme === 'royal_night' })),
        },
      },
    });
    await renderRouter(APP, { initialUrl: '/rewards/themes' });
    await user().press(await screen.findByTestId('rewards-theme-use-royal_night'));
    await waitFor(() =>
      expect(screen.getByTestId('rewards-theme-royal_night')).toHaveAccessibleName(
        'Royal night, In use',
      ),
    );
    expect(sent[0]).toMatchObject({ path: 'PUT /themes/selected', body: { theme: 'royal_night' } });
  });

  it('not enough coins: Buy is disabled with how many more are needed', async () => {
    serve(routes(30));
    await renderRouter(APP, { initialUrl: '/rewards/themes' });
    expect(await screen.findByText('20 more coins needed')).toBeOnTheScreen();
    expect(screen.getByTestId('rewards-theme-buy-sunset')).toBeDisabled();
  });
});

it('a medal stands over the badges only until the first one is earned', async () => {
  serve({
    ...BASE,
    'GET /badges': {
      status: 200,
      body: { badges: BADGES.badges.map((b) => ({ ...b, earnedAt: null })) },
    },
  });
  const first = await renderRouter(APP, { initialUrl: '/rewards' });
  await screen.findByTestId('rewards-badge-streak_7');
  await waitFor(() => expect(artIn()).toContain('sports-medal'));
  await first.unmount();
  resetMemoryCacheForTests();
  serve(BASE);
  await renderRouter(APP, { initialUrl: '/rewards' });
  await screen.findByTestId('rewards-badge-streak_7');
  await waitFor(() => expect(artIn()).not.toContain('?'));
  expect(artIn()).not.toContain('sports-medal');
});

it('no coins yet: the history shows its art', async () => {
  serve({ 'GET /coins/history': { status: 200, body: { entries: [], nextCursor: null } } });
  await renderRouter(APP, { initialUrl: '/rewards/history' });
  await waitFor(() => expect(artIn()).toContain('star'));
});
