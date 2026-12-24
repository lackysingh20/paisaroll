/**
 * What a sign-out forgets, as the member sees it (owner, question 17): the first Home after signing
 * in again has no "Since yesterday" line, and what was shown once isn't shown again. Item by item:
 * storage-clear-matrix.test.tsx.
 */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { markIntroSeen } from '@/features/intro/model/introSeen';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

import { markPromptDone, markPromptDue, promptDue } from './model/prompts';
import { clearVisitForTests, loadVisit, saveVisit } from './model/what-changed';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
let ended = false;

const signedIn = () =>
  createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: USER,
  });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  ended = false;
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  clearVisitForTests();
  markIntroSeen();
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    if (path === '/auth/logout') return new Response(null, { status: 204 });
    if (ended) {
      return Response.json(
        { error: { code: 'session_revoked', message: 'Please sign in again.' } },
        { status: 401 },
      );
    }
    if (path === '/coins') return Response.json({ balance: 120, nextExpiry: null, tasks: [] });
    if (path === '/streak') {
      return Response.json({
        current: 6,
        best: 6,
        freezesHeld: 0,
        todayLogged: true,
        lastLoggedDay: null,
      });
    }
    return new Response(null, { status: 404 });
  });
  saveVisit({ userId: USER, day: '2026-12-09', coins: 100, streak: 5, pendingIds: [] });
  markPromptDue(USER, 'analyticsCard');
  markPromptDone(USER, 'analyticsCard');
  await signedIn();
});
afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

it.each([
  [
    'Log out',
    async () => {
      const u = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      await act(async () => router.navigate('/you'));
      await u.press(await screen.findByTestId('you-log-out'));
      await u.press(await screen.findByTestId('you-log-out-confirm'));
    },
  ],
  [
    'the server ending the session while Home is open',
    async () => {
      ended = true;
      resetMemoryCacheForTests();
      await act(async () => router.navigate('/you'));
      await act(async () => router.navigate('/'));
    },
  ],
])('after %s, the next Home starts fresh and asks nothing twice', async (_how, end) => {
  const app = await renderRouter(APP, { initialUrl: '/' });
  expect(await screen.findByTestId('home-what-changed')).toHaveTextContent(/^Since yesterday/);

  await end();
  await waitFor(() => expect(app.getPathname()).toBe('/welcome'));
  // Home saves its visit when it closes, so look once everything has closed.
  await screen.unmount();
  expect(loadVisit()).toBeNull();

  ended = false;
  await signedIn();
  await renderRouter(APP, { initialUrl: '/' });
  expect(await screen.findByText('120 coins')).toBeOnTheScreen();
  expect(await screen.findByText('6-day streak')).toBeOnTheScreen();
  expect(screen.queryByTestId('home-what-changed')).toBeNull();
  markPromptDue(USER, 'analyticsCard'); // as setup does
  expect(promptDue(USER, 'analyticsCard')).toBe(false);
});
