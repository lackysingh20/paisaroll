/**
 * The lists that grow with a user's history mount only the rows near the screen
 * (docs/qa/load-and-performance.md).
 */
import { act, screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { homeRoutes, NOW, serve, signIn, signOut } from './home/testing/signed-in-home';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  await signIn();
});
afterEach(async () => {
  jest.useRealTimers();
  await signOut();
});

const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(1_000)));
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

it('Goals: 50 achieved goals open without mounting all 50', async () => {
  const goals = Array.from({ length: 50 }, (_, i) => ({
    id: `0193a1b2-0000-7000-8000-${String(i).padStart(12, '0')}`,
    kind: 'custom',
    tile: 'new_phone',
    name: `Goal ${i}`,
    targetPaise: 1_500_000,
    savedPaise: 1_500_000,
    openingPaise: 0,
    targetDate: '2027-03-10',
    etaMonths: null,
    monthlyTargetPaise: 150_000,
    dailyTargetPaise: 5_000,
    milestonesReached: [25, 50, 75, 100],
    status: 'achieved',
    createdAt: '2026-11-01T10:00:00+05:30',
    achievedAt: '2026-11-20T10:00:00+05:30',
  }));
  serve(homeRoutes({ 'GET /goals': { status: 200, body: { goals } } }));
  await renderRouter('./src/app', { initialUrl: '/goals' });
  await user().press(await screen.findByTestId('goals-achieved-toggle'));
  await settle();
  const rows = screen.getAllByTestId(/^goal-achieved-/).length;
  expect(rows).toBeGreaterThan(5);
  expect(rows).toBeLessThan(25);
});

it('Coin history: a year of rows opens without mounting them all', async () => {
  const entries = Array.from({ length: 750 }, (_, i) => ({
    id: `e${i}`,
    type: 'earn',
    reason: 'daily_log',
    coins: 5,
    on: '2026-12-01',
    expiresOn: null,
    detail: null,
  }));
  serve(homeRoutes({ 'GET /coins/history': { status: 200, body: { entries, nextCursor: 'c' } } }));
  await renderRouter('./src/app', { initialUrl: '/rewards/history' });
  await screen.findByTestId('rewards-history-e0');
  await settle();
  const rows = screen.getAllByTestId(/^rewards-history-e\d/).length;
  expect(rows).toBeGreaterThan(5);
  expect(rows).toBeLessThan(25);
  expect(screen.getByTestId('rewards-history-more')).toBeOnTheScreen();
});
