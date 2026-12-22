/** Help opens without signing in and shows no account data (conflict-log 99). */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Linking } from 'react-native';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { useSession as mockUseSession, type Session } from '@/core/session/SessionProvider';
import { resetLaunchForTests } from '@/features/home/launch';
import { markIntroSeen } from '@/features/intro/model/introSeen';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import { resetEntriesOutboxForTests } from '@/features/spends/testing/memory-outbox';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

let mockSession: Session;
jest.mock('@/core/telemetry/screens', () => ({
  ...jest.requireActual<typeof import('@/core/telemetry/screens')>('@/core/telemetry/screens'),
  // The root layout calls this inside the providers: a place to read the session from.
  useScreenViews: () => {
    mockSession = mockUseSession();
  },
}));

const APP = './src/app';
let paths: string[];

beforeEach(() => {
  resetLaunchForTests();
  resetMemoryCacheForTests();
  resetEntriesOutboxForTests();
  markIntroSeen();
  paths = [];
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    paths.push(path);
    if (path !== '/config') return new Response(null, { status: 404 });
    return Response.json({
      configVersion: 1,
      flags: { plusEnabled: false, partnerProductsEnabled: false },
      minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
      values: { 'support.whatsapp': '919800000001' },
    });
  });
});
afterEach(async () => {
  jest.restoreAllMocks();
  await createSecureTokenStore().clear();
});

it('opens from the link, with no support ID and no call for account data', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await renderRouter(APP, { initialUrl: '/you/help' });
  await waitFor(() => expect(mockSession.status).toBe('signedOut'));
  const whatsapp = await screen.findByTestId('help-whatsapp');
  expect(screen).toHavePathname('/you/help');
  expect(screen.queryByTestId('help-support-id')).toBeNull();
  await userEvent.setup().press(whatsapp);
  // No half-finished "my support ID is".
  expect(open).toHaveBeenCalledWith('https://wa.me/919800000001');
  expect(new Set(paths)).toEqual(new Set(['/config']));

  await userEvent.setup().press(screen.getByTestId('help-faq-delete-account'));
  expect(await screen.findByTestId('faq-answer')).toBeOnTheScreen();
  await act(async () => router.back());
  await act(async () => router.back());
  await waitFor(() => expect(screen).toHavePathname('/welcome'));
});

it('stays open when the session ends under it, without the support ID; Back goes to the start', async () => {
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: Date.now() + 3_600_000,
    refreshToken: 'test-refresh',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
  // N03 on the old phone: the app still thinks it is signed in, over the screen last open.
  await renderRouter(APP, { initialUrl: '/plan' });
  await waitFor(() => expect(mockSession.status).toBe('signedIn'));
  await act(async () => router.push('/you/help'));
  expect(await screen.findByTestId('help-support-id')).toBeOnTheScreen();
  await act(async () => mockSession.signOut());
  await waitFor(() => expect(screen.queryByTestId('help-support-id')).toBeNull());
  expect(screen).toHavePathname('/you/help');
  expect(screen.getByTestId('help-screen')).toBeOnTheScreen();
  await act(async () => router.back());
  await waitFor(() => expect(screen).toHavePathname('/welcome'));
});

it('an open article stays open too, over Help', async () => {
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: Date.now() + 3_600_000,
    refreshToken: 'test-refresh',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
  await renderRouter(APP, { initialUrl: '/you/help/delete-account' });
  await waitFor(() => expect(mockSession.status).toBe('signedIn'));
  await act(async () => mockSession.signOut());
  expect(screen).toHavePathname('/you/help/delete-account');
  await act(async () => router.back());
  await waitFor(() => expect(screen).toHavePathname('/you/help'));
});
