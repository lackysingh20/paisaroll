/** Conflict-log 107 C1: one line at the top of the four tabs while offline (PRD §3.2 offline row). */
import { screen } from '@testing-library/react-native';
import * as Network from 'expo-network';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { resetOfflineBannerForTests } from '@/core/shell/OfflineBanner';
import { track } from '@/core/telemetry/analytics';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/telemetry/analytics', () => ({
  ...jest.requireActual<object>('@/core/telemetry/analytics'),
  track: jest.fn(),
}));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const LINE = 'You’re offline. Showing what was saved.';

beforeEach(async () => {
  resetOfflineBannerForTests();
  (platformFetch as jest.Mock).mockResolvedValue(new Response(null, { status: 404 }));
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: Date.now() + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});
afterEach(async () => {
  (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue({
    isConnected: true,
    isInternetReachable: true,
  });
  await createSecureTokenStore().clear();
});

it.each([
  ['/', 'home'],
  ['/spends', 'spends'],
  ['/goals', 'goals'],
  ['/you', 'you'],
])('%s offline: the banner line at the top', async (url, tab) => {
  (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue({
    isConnected: false,
    isInternetReachable: false,
  });
  await renderRouter('./src/app', { initialUrl: url });
  expect(await screen.findByTestId(`offline-banner-${tab}`)).toHaveTextContent(LINE);
  expect(track).toHaveBeenCalledWith('offline_banner_shown');
});

it.each([
  ['/', 'home'],
  ['/you', 'you'],
])('%s online: no banner', async (url, tab) => {
  await renderRouter('./src/app', { initialUrl: url });
  await screen.findAllByRole('header');
  expect(screen.queryByTestId(`offline-banner-${tab}`)).toBeNull();
});
