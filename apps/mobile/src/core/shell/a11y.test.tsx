/** The accessibility pass (gate G3): what the app's root gives every screen. */
import { ThemeProvider } from '@paisaroll/ui';
import { render, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo, Platform } from 'react-native';

import { createSecureTokenStore } from '@/core/api';
import '@/core/strings';

import { SystemGate } from './SystemGate';

/** Requests that never answer, so a screen stays on its skeleton. */
jest.mock('@/core/api/platform-fetch', () => ({
  platformFetch: jest.fn(() => new Promise(() => undefined)),
}));

const TOKENS = {
  accessToken: 'test-access',
  accessExpiresAt: Date.now() + 15 * 60_000,
  refreshToken: 'test-refresh',
  userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
};

afterEach(() => createSecureTokenStore().clear());

it('a loading screen says "Loading" as one busy element (components.md §32)', async () => {
  await createSecureTokenStore().save(TOKENS);
  await renderRouter('./src/app', { initialUrl: '/rewards' });
  expect(await screen.findByLabelText('Loading')).toBeBusy();
});

it('only the screen in front says "Loading": the tabs behind it are quiet', async () => {
  const os = Platform.OS;
  const announce = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockClear()
    .mockImplementation(() => undefined);
  await createSecureTokenStore().save(TOKENS);
  Platform.OS = 'ios';
  await renderRouter('./src/app', { initialUrl: '/rewards' });
  await screen.findByLabelText('Loading');
  Platform.OS = os;
  expect(announce.mock.calls).toEqual([['Loading', { queue: true }]]);
});

it('P-SystemGate reads its message when it takes the screen over', async () => {
  const os = Platform.OS;
  const announce = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockImplementation(() => undefined);
  Platform.OS = 'ios';
  await render(
    <ThemeProvider>
      <SystemGate kind="paused" url={null} onRetry={jest.fn()} />
    </ThemeProvider>,
  );
  Platform.OS = os;
  const title = 'PaisaRoll is taking a short break. Your data is safe. Try again soon.';
  expect(announce).toHaveBeenCalledWith(title, { queue: true });
  expect(screen.getByTestId('system-gate')).toHaveProp('accessibilityLiveRegion', 'polite');
  expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
});
