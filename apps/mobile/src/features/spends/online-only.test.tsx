/**
 * PRD §3.2: actions that need the server are disabled with "Needs internet" while the phone is
 * offline, not refused after the tap. P-Setup, P-Balance and P-StmtUpload (C7). P-PlanInputs waits
 * for the owner (lane B L2).
 */
import { screen } from '@testing-library/react-native';
import * as Network from 'expo-network';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const NOT_TAKEN = { error: { code: 'quiz_not_taken', message: 'Find your money level first.' } };

beforeEach(async () => {
  (platformFetch as jest.Mock).mockImplementation(
    async () =>
      new Response(JSON.stringify(NOT_TAKEN), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      }),
  );
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: Date.now() + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(() => createSecureTokenStore().clear());

const offline = () =>
  (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue({
    isConnected: false,
    isInternetReachable: false,
  });

afterEach(() =>
  (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue({
    isConnected: true,
    isInternetReachable: true,
  }),
);

it.each([
  ['/setup', 'setup-save'],
  ['/balance', 'balance-save'],
  ['/statement/upload', 'statement-submit'],
])('%s offline: the action is disabled with "Needs internet"', async (url, button) => {
  offline();
  await renderRouter('./src/app', { initialUrl: url });
  expect(await screen.findByText('Needs internet')).toBeOnTheScreen();
  expect(screen.getByTestId(button)).toBeDisabled();
});

it.each(['/setup', '/balance'])('%s online: no "Needs internet"', async (url) => {
  await renderRouter('./src/app', { initialUrl: url });
  await screen.findByRole('header');
  expect(screen.queryByText('Needs internet')).toBeNull();
});
