/**
 * Where the coin and the badge art go (art-direction.md §4.3–§4.4): beside every coin amount on
 * Rewards and in the coin history, and one drawing for each badge the API can send.
 */
import { BADGE_ART, ThemeProvider } from '@paisaroll/ui';
import { render, screen, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import {
  homeRoutes,
  NOW,
  serve,
  signIn,
  signOut,
  STREAK,
} from '@/features/home/testing/signed-in-home';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

import { BADGE_ORDER, type CoinTask } from './model/rewards';
import { Medallion } from './ui/Medallion';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
const HIDDEN = { includeHiddenElements: true };
const TASKS: CoinTask[] = [
  { reason: 'first_goal', coins: 25, state: 'available', progress: null },
  { reason: 'tracker_setup', coins: 50, state: 'earned', progress: null },
  { reason: 'streak_week', coins: 20, state: 'in_progress', progress: { done: 1, total: 7 } },
];

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  await signIn();
  serve(
    homeRoutes({
      'GET /coins': { status: 200, body: { balance: 100, nextExpiry: null, tasks: TASKS } },
      'GET /streak': { status: 200, body: STREAK },
      'GET /badges': {
        status: 200,
        body: { badges: BADGE_ORDER.map((badge) => ({ badge, earnedAt: null })) },
      },
      'GET /coins/history': {
        status: 200,
        body: {
          entries: [
            { id: 'e1', type: 'earned', reason: 'first_goal', coins: 25, on: '2026-12-08' },
            { id: 'e2', type: 'spent', reason: 'streak_freeze', coins: -50, on: '2026-12-09' },
          ],
          nextCursor: null,
        },
      },
      'GET /coins/pending': {
        status: 200,
        body: {
          items: [{ id: 'p1', reason: 'referral', coins: 100, expectedOn: '2026-12-20' }],
        },
      },
    }),
  );
});
afterEach(async () => {
  jest.useRealTimers();
  await signOut();
});

const coinsIn = (testID: string) =>
  within(screen.getByTestId(testID)).queryAllByTestId('coin-glyph', HIDDEN);

it('Rewards: a coin beside the balance and each task’s coins, not beside "In progress" or days', async () => {
  await renderRouter(APP, { initialUrl: '/rewards' });
  await screen.findByTestId('rewards-balance');
  expect(coinsIn('rewards-balance')).toHaveLength(1);
  expect(coinsIn('rewards-task-first_goal')).toHaveLength(1);
  expect(coinsIn('rewards-task-tracker_setup')).toHaveLength(1);
  expect(coinsIn('rewards-task-streak_week')).toHaveLength(0);
  expect(coinsIn('rewards-open-invite')).toHaveLength(0);
});

it('coin history: a coin beside every amount', async () => {
  await renderRouter(APP, { initialUrl: '/rewards/history' });
  await screen.findByTestId('rewards-history-e1');
  for (const id of ['rewards-history-e1', 'rewards-history-e2'])
    expect(coinsIn(id)).toHaveLength(1);
  expect(
    within(await screen.findByTestId('rewards-history-pending-p1')).getAllByTestId(
      'coin-glyph',
      HIDDEN,
    ),
  ).toHaveLength(1);
});

it('every badge has its own art, and Rewards asks for it by name', async () => {
  expect(Object.keys(BADGE_ART).sort()).toEqual([...BADGE_ORDER].sort());
  await renderRouter(APP, { initialUrl: '/rewards' });
  await screen.findByTestId('rewards-balance');
  for (const badge of BADGE_ORDER)
    expect(
      within(screen.getByTestId(`rewards-badge-${badge}`)).getByTestId(
        `badge-art-${badge}`,
        HIDDEN,
      ),
    ).toBeOnTheScreen();
});

it.each([true, false])('the sheet draws the badge it is about (earned: %s)', async (earned) => {
  await render(
    <ThemeProvider scheme="light">
      <Medallion badge="squad_builder" earned={earned} size={96} />
    </ThemeProvider>,
  );
  expect(screen.getByTestId('badge-art-squad_builder', HIDDEN)).toBeOnTheScreen();
});
