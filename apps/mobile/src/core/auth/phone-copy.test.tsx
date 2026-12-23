/** P-Phone's words (PRD v1 §5.2; copy-style DIS-10). */
import { act, screen } from '@testing-library/react-native';
import * as Network from 'expo-network';
import { renderRouter } from 'expo-router/testing-library';

import { platformFetch } from '@/core/api/platform-fetch';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

beforeEach(() =>
  (platformFetch as jest.Mock).mockResolvedValue(new Response(null, { status: 204 })),
);

const DIS_10 =
  'We never ask for your net-banking password, card PIN or UPI PIN, and we never sell your data.';

it('asks for the number to save the plan, with DIS-10', async () => {
  await renderRouter('./src/app', { initialUrl: '/phone?from=save' });
  expect(await screen.findByRole('header', { name: 'Enter your mobile number' })).toBeOnTheScreen();
  expect(screen.getByText("We'll send a code to save your plan.")).toBeOnTheScreen();
  expect(screen.getByText(DIS_10)).toBeOnTheScreen();
});

it('says "Welcome back" in log-in mode', async () => {
  await renderRouter('./src/app', { initialUrl: '/phone?from=login' });
  expect(await screen.findByRole('header', { name: 'Welcome back' })).toBeOnTheScreen();
  expect(screen.getByText(DIS_10)).toBeOnTheScreen();
});

it('offline: says it needs internet under the number and the button waits (PRD §5.2)', async () => {
  (Network.getNetworkStateAsync as jest.Mock).mockResolvedValueOnce({
    isConnected: false,
    isInternetReachable: false,
  });
  await renderRouter('./src/app', { initialUrl: '/phone?from=save' });
  expect(await screen.findByText('Needs internet to send your code.')).toBeOnTheScreen();
  expect(screen.getByTestId('phone-submit')).toBeDisabled();

  const listener = (Network.addNetworkStateListener as jest.Mock).mock.calls.at(-1)![0] as (
    s: object,
  ) => void;
  await act(async () => listener({ isConnected: true, isInternetReachable: true }));
  expect(screen.queryByText('Needs internet to send your code.')).toBeNull();
  expect(screen.getByTestId('phone-submit')).toBeEnabled();
});
