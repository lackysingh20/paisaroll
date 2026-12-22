/** `error_shown` where P-Goals, P-GoalDetail, P-GoalEdit and P-Deposit draw an error (WS-3 Requests). */
import { screen, userEvent, waitFor } from '@testing-library/react-native';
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

import type { Goal } from './model/goals';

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

type Reply = { status: number; body?: unknown } | 'network';
const FAULT: Reply = {
  status: 500,
  body: { error: { code: 'internal_error', message: 'Something went wrong.' } },
};

function serve(routes: Record<string, Reply>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const reply = routes[`${req.method} ${new URL(req.url).pathname}`];
    if (reply === 'network') throw new TransportError('network');
    if (!reply) return new Response(null, { status: 404 });
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { 'content-type': 'application/json' },
    });
  });
}

let track: jest.SpyInstance;
const shown = () =>
  track.mock.calls.filter(([name]) => name === 'error_shown').map(([, props]) => props as unknown);
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  track.mockRestore();
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

const PHONE: Goal = {
  id: '0193a1b2-0000-7000-8000-000000000001',
  kind: 'custom',
  tile: 'new_phone',
  name: 'New phone',
  targetPaise: 1_500_000,
  savedPaise: 600_000,
  openingPaise: 0,
  targetDate: '2027-03-10',
  etaMonths: null,
  monthlyTargetPaise: 150_000,
  dailyTargetPaise: 5_000,
  milestonesReached: [25],
  status: 'active',
  createdAt: '2026-11-01T10:00:00+05:30',
  achievedAt: null,
};
const GOALS: Reply = { status: 200, body: { goals: [PHONE] } };

describe('error_shown', () => {
  it('P-Goals: the list cannot load', async () => {
    serve({ 'GET /goals': FAULT });
    await renderRouter(APP, { initialUrl: '/goals' });
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-Goals', error_code: 'internal_error', retryable: true },
      ]),
    );
  });

  it('P-Goals: a 503 with an unexpected code is worth trying again', async () => {
    serve({
      'GET /goals': {
        status: 503,
        body: { error: { code: 'goals_paused', message: 'Something went wrong.' } },
      },
    });
    await renderRouter(APP, { initialUrl: '/goals' });
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-Goals', error_code: 'goals_paused', retryable: true },
      ]),
    );
  });

  it('P-GoalDetail: the history cannot load', async () => {
    serve({ 'GET /goals': GOALS, [`GET /goals/${PHONE.id}/deposits`]: 'network' });
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}` });
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-GoalDetail', error_code: 'network', retryable: true },
      ]),
    );
  });

  it('P-GoalEdit: the goal cannot be saved', async () => {
    serve({ 'GET /goals': { status: 200, body: { goals: [] } }, 'POST /goals': FAULT });
    await renderRouter(APP, { initialUrl: '/goals/new' });
    await user().press(await screen.findByRole('radio', { name: 'Bike' }));
    await user().type(screen.getByTestId('goal-target'), '60000');
    await user().press(screen.getByRole('button', { name: 'Start my goal' }));
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-GoalEdit', error_code: 'internal_error', retryable: true },
      ]),
    );
  });

  it('P-Deposit: the money cannot be added', async () => {
    serve({ 'GET /goals': GOALS, [`POST /goals/${PHONE.id}/deposits`]: FAULT });
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}/deposit?mode=deposit` });
    await user().type(await screen.findByTestId('deposit-amount'), '500');
    await user().press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-Deposit', error_code: 'internal_error', retryable: true },
      ]),
    );
  });

  it('P-Deposit: the money cannot be taken out offline', async () => {
    serve({ 'GET /goals': GOALS, [`POST /goals/${PHONE.id}/deposits`]: 'network' });
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}/deposit?mode=withdrawal` });
    await user().type(await screen.findByTestId('deposit-amount'), '500');
    await user().press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(shown()).toEqual([{ screen_id: 'P-Deposit', error_code: 'network', retryable: true }]),
    );
  });
});
