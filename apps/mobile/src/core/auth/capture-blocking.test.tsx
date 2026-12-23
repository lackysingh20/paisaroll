import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';

/**
 * Screen capture stays blocked for as long as a one-time code is on screen (PRD §3.7 rule 1). This
 * runs the real `expo-screen-capture` hook over a stand-in for its native module, because the
 * library counts blocks by key: two screens that share a key release each other's block.
 */
const mockCapture = { blocked: false };
jest.mock('expo-screen-capture', () => jest.requireActual('expo-screen-capture'));
jest.mock('expo-screen-capture/build/ExpoScreenCapture', () => ({
  __esModule: true,
  default: {
    preventScreenCapture: jest.fn(async () => void (mockCapture.blocked = true)),
    allowScreenCapture: jest.fn(async () => void (mockCapture.blocked = false)),
  },
}));
jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const APP = './src/app';
const ID = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const ME = {
  id: ID,
  phoneMasked: '+91 ••••• ••210',
  name: null,
  email: null,
  referralCode: 'AB12CD34',
  createdAt: '2026-12-06T10:00:00+05:30',
  onboarding: { quizCompleted: false, trackerSetUp: false },
};
const TICKS = ['consents-age', 'consents-terms', 'consents-updates'];

beforeEach(() => {
  mockCapture.blocked = false;
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    const body = req.method === 'GET' ? null : await req.json().catch(() => null);
    const reply = (status: number, data: unknown) => Response.json(data, { status });
    if (path === '/auth/otp/send')
      return reply(202, {
        otpRequestId: ID,
        channel: 'sms',
        expiresInSeconds: 300,
        resendAfterSeconds: 30,
      });
    if (path === '/auth/otp/verify' && body.consents.length === 0)
      return reply(400, { error: { code: 'consents_required', message: 'Consents needed.' } });
    if (path === '/auth/otp/verify')
      return reply(200, {
        tokens: {
          accessToken: 'a',
          accessTokenExpiresInSeconds: 1800,
          refreshToken: 'r',
          refreshTokenExpiresInSeconds: 2592000,
        },
        user: ME,
        isNewUser: true,
      });
    if (path === '/me') return reply(200, ME);
    if (path === '/config')
      return reply(200, {
        configVersion: 1,
        flags: { plusEnabled: false, partnerProductsEnabled: false },
        minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
        values: {
          'consent.terms_privacy.version': '1.0',
          'consent.account_updates.version': '1.0',
        },
      });
    return reply(404, { error: { code: 'not_found', message: 'Not found.' } });
  });
});

afterEach(async () => {
  (platformFetch as jest.Mock).mockReset();
  await createSecureTokenStore().clear();
});

async function reachConsents(user: ReturnType<typeof userEvent.setup>) {
  await renderRouter(APP, { initialUrl: '/phone' });
  expect(mockCapture.blocked).toBe(false);
  await user.type(screen.getByTestId('phone-input'), '9876543210');
  await user.press(screen.getByRole('button', { name: 'Send code' }));
  const code = await screen.findByTestId('otp-input');
  await waitFor(() => expect(mockCapture.blocked).toBe(true));
  await user.type(code, '482913');
  await screen.findByTestId('consents-submit');
}

describe('screen capture while a one-time code is on screen (PRD §3.7)', () => {
  it('stays blocked on P-OTP after going back from P-Consent, until P-OTP closes', async () => {
    const user = userEvent.setup();
    await reachConsents(user);
    expect(mockCapture.blocked).toBe(true);

    await act(async () => router.back());
    await waitFor(() => expect(screen).toHavePathname('/otp'));
    expect(mockCapture.blocked).toBe(true);

    await act(async () => router.back());
    await waitFor(() => expect(screen).toHavePathname('/phone'));
    expect(mockCapture.blocked).toBe(false);
  });

  it('is allowed again once sign-up is over', async () => {
    const user = userEvent.setup();
    await reachConsents(user);
    for (const id of TICKS) await user.press(screen.getByTestId(id));
    await user.press(screen.getByTestId('consents-submit'));
    await user.type(await screen.findByTestId('name-input'), 'Asha Rao');
    await user.press(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(screen).toHavePathname('/setup'));
    expect(mockCapture.blocked).toBe(false);
  });

  it.each([
    ['P-Delete', '/you/privacy/delete', null],
    ['P-Export', '/you/privacy/export', 'export-request'],
    ['P-PhoneChange', '/you/phone', null],
  ])('is blocked on the code step of %s, and allowed after leaving', async (_name, url, opener) => {
    await createSecureTokenStore().save({
      accessToken: 'a',
      accessExpiresAt: Date.now() + 3_600_000,
      refreshToken: 'r',
      userId: ID,
    });
    await renderRouter(APP, { initialUrl: url });
    if (opener) await userEvent.setup().press(await screen.findByTestId(opener));
    await waitFor(() => expect(mockCapture.blocked).toBe(true));
    await act(async () => router.replace('/you'));
    await waitFor(() => expect(mockCapture.blocked).toBe(false));
  });
});
