/** `error_shown` where P-Bills and P-BillEdit draw an error (WS-3 Requests). */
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

describe('error_shown', () => {
  it('P-Bills: the list cannot load', async () => {
    serve({ 'GET /bills': FAULT });
    await renderRouter(APP, { initialUrl: '/bills' });
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-Bills', error_code: 'internal_error', retryable: true },
      ]),
    );
  });

  it('P-BillEdit: the bill cannot be saved', async () => {
    serve({ 'GET /bills': { status: 200, body: { bills: [] } }, 'POST /bills': 'network' });
    await renderRouter(APP, { initialUrl: '/bills/new' });
    await user().type(await screen.findByTestId('bill-name'), 'Wifi');
    await user().type(screen.getByTestId('bill-amount'), '999');
    await user().press(screen.getByRole('radio', { name: '5' }));
    await user().press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-BillEdit', error_code: 'network', retryable: true },
      ]),
    );
  });
});
