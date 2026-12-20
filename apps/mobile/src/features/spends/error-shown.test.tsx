/** `error_shown` where P-Spends, P-CyclePicker, P-EntryList and P-Balance draw an error. */
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';

import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';
import type { TrackerSummary } from './model/summary';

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
const SUMMARY: TrackerSummary = {
  asOf: new Date(NOW - 60_000).toISOString(),
  cycle: {
    start: '2026-12-01',
    end: '2026-12-31',
    nextSalaryDate: '2027-01-01',
    status: 'open',
    lateEntriesUntil: null,
  },
  balancePaise: 2_000_000,
  balanceUpdatedAt: new Date(NOW).toISOString(),
  outdated: null,
  billsDuePaise: 500_000,
  setAsidePaise: 600_000,
  leftUntilSalaryPaise: 900_000,
  perDayPaise: 40_909,
  daysToSalary: 22,
  spentPaise: 0,
  incomePaise: 0,
  lifestyleLeftPaise: 300_000,
  beyondRollPaise: 0,
};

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

describe('error_shown', () => {
  it('P-Spends: the money card cannot load', async () => {
    serve({ 'GET /tracker/summary': FAULT });
    await renderRouter(APP, { initialUrl: '/spends' });
    await screen.findByTestId('card-error');
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-Spends', error_code: 'internal_error', retryable: true },
      ]),
    );
  });

  it('P-Spends: offline with nothing saved is a network error', async () => {
    serve({ 'GET /tracker/summary': 'network' });
    await renderRouter(APP, { initialUrl: '/spends' });
    await screen.findByTestId('card-error');
    await waitFor(() =>
      expect(shown()).toEqual([{ screen_id: 'P-Spends', error_code: 'network', retryable: true }]),
    );
  });

  it('P-CyclePicker: the list cannot load', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY }, 'GET /cycles': FAULT });
    await renderRouter(APP, { initialUrl: '/cycles' });
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-CyclePicker', error_code: 'internal_error', retryable: true },
      ]),
    );
  });

  it('P-EntryList: a past cycle cannot load', async () => {
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /cycles/2026-11-01/entries': 'network',
    });
    await renderRouter(APP, { initialUrl: '/entries?cycle=2026-11-01' });
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-EntryList', error_code: 'network', retryable: true },
      ]),
    );
  });

  it('P-Balance: the balance cannot be saved', async () => {
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'PUT /tracker/balance': FAULT,
    });
    await renderRouter(APP, { initialUrl: '/balance' });
    await user().type(await screen.findByTestId('balance-amount'), '15000');
    await user().press(screen.getByTestId('balance-save'));
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-Balance', error_code: 'internal_error', retryable: true },
      ]),
    );
  });

  it('nothing when the screens load', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    await renderRouter(APP, { initialUrl: '/spends' });
    await screen.findByTestId('card-balance');
    expect(shown()).toEqual([]);
  });
});
