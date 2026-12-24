/**
 * A push tapped while the app was killed (notifications.md G8): the right screen opens, showing what
 * the server says now and not what the phone last saved. The real OutboxProvider runs, on Node's
 * SQLite, so the saved copy is read as it is on a phone.
 */
import { screen, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import * as ExpoSQLite from 'expo-sqlite';

import type { SqliteMock } from '../../../__mocks__/expo-sqlite';
import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { openUserDatabase } from '@/core/db';
import { createOutboxStore } from '@/core/outbox/store';
import type { Goal } from '@/features/goals/model/goals';
import { resetLaunchForTests } from '@/features/home/launch';
import { markIntroSeen } from '@/features/intro/model/introSeen';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';

import * as Responses from './notification-responses';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const { testing } = ExpoSQLite as unknown as SqliteMock;
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const GOAL: Goal = {
  id: '0193a1b2-0000-7000-8000-000000000001',
  kind: 'custom',
  tile: 'new_phone',
  name: 'New phone',
  targetPaise: 1_500_000,
  savedPaise: 300_000,
  openingPaise: 0,
  targetDate: '2027-03-10',
  etaMonths: null,
  monthlyTargetPaise: 150_000,
  dailyTargetPaise: 5_000,
  milestonesReached: [],
  status: 'active',
  createdAt: '2026-11-01T10:00:00+05:30',
  achievedAt: null,
};

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  testing.reset();
  resetLaunchForTests();
  resetMemoryCacheForTests();
  markIntroSeen();
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'test-refresh',
    userId: USER,
  });
  // The last run saved the goal at ₹3,000, then the OS killed the app.
  const before = await openUserDatabase(USER);
  createOutboxStore(before.db, { now: Date.now }).saveSnapshot('goals', [GOAL]);
  before.close();

  (platformFetch as jest.Mock).mockImplementation(async (request: Request) => {
    const { pathname } = new URL(request.url);
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    if (pathname === '/goals') return json({ goals: [{ ...GOAL, savedPaise: 600_000 }] });
    if (pathname === `/goals/${GOAL.id}/deposits`) return json({ deposits: [], nextCursor: null });
    return json({ error: { code: 'not_found', message: '' } }, 404);
  });
  (Responses.useLastNotificationResponse as jest.Mock).mockReturnValue({
    actionIdentifier: 'expo.modules.notifications.actions.DEFAULT',
    notification: {
      date: NOW,
      request: {
        identifier: 'push-1',
        content: { data: { url: `paisaroll://goals/${GOAL.id}`, kind: 'N15', variant: 'v1' } },
      },
    },
  });
});
afterEach(async () => {
  (Responses.useLastNotificationResponse as jest.Mock).mockReturnValue(null);
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

it('opens the goal with the amount the server has now', async () => {
  await renderRouter('./src/app', { initialUrl: '/' });
  await waitFor(() => expect(screen).toHavePathname(`/goals/${GOAL.id}`));
  const progress = await screen.findByTestId('goal-progress');
  await waitFor(() => expect(within(progress).getByText(/6,000/)).toBeOnTheScreen());
  expect(screen.queryByText(/3,000/)).toBeNull();
});
