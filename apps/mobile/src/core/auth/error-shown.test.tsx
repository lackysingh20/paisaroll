/** `error_shown` on the sign-in screens (events.md §4.1). */
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(async () => ({})) }));

const APP = './src/app';
const ID = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const fail = (status: number, code: string) =>
  Response.json({ error: { code, message: 'Kind words from the server.' } }, { status });

/** A server that signs a new user in, failing the one step `failing` names. */
function serve(failing: 'send' | 'verify' | 'consents' | 'profile') {
  let verifies = 0;
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    if (path === '/auth/otp/send')
      return failing === 'send'
        ? fail(429, 'rate_limited')
        : Response.json(
            {
              otpRequestId: ID,
              channel: 'sms',
              expiresInSeconds: 300,
              resendAfterSeconds: 30,
            },
            { status: 202 },
          );
    if (path === '/auth/otp/verify') {
      verifies++;
      if (failing === 'verify') return fail(400, 'otp_invalid');
      if (verifies === 1) return fail(400, 'consents_required');
      if (failing === 'consents') return fail(503, 'service_unavailable');
      return Response.json({
        tokens: {
          accessToken: 'a',
          accessTokenExpiresInSeconds: 1800,
          refreshToken: 'r',
          refreshTokenExpiresInSeconds: 2592000,
        },
        user: {
          id: ID,
          phoneMasked: '+91 ••••• ••210',
          name: null,
          email: null,
          referralCode: 'NEW123',
          createdAt: '2026-12-06T10:00:00+05:30',
          onboarding: { quizCompleted: false, trackerSetUp: false },
        },
        isNewUser: true,
      });
    }
    if (path === '/me' && req.method === 'PATCH') return fail(500, 'internal_error');
    if (path === '/config')
      return Response.json({
        configVersion: 1,
        flags: { plusEnabled: false, partnerProductsEnabled: false },
        minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
        values: {
          'consent.terms_privacy.version': '1.0',
          'consent.account_updates.version': '1.0',
        },
      });
    return fail(404, 'not_found');
  });
}

let track: jest.SpyInstance;
const shown = () =>
  track.mock.calls.filter(([name]) => name === 'error_shown').map(([, props]) => props as unknown);

beforeEach(() => {
  track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
});
afterEach(() => {
  track.mockRestore();
  (platformFetch as jest.Mock).mockReset();
});

jest.setTimeout(15_000);

async function toCode(user: ReturnType<typeof userEvent.setup>) {
  await renderRouter(APP, { initialUrl: '/phone' });
  await user.type(screen.getByTestId('phone-input'), '98765 43210');
  await user.press(screen.getByRole('button', { name: 'Send code' }));
}

async function toConsents(user: ReturnType<typeof userEvent.setup>) {
  await toCode(user);
  await user.type(await screen.findByTestId('otp-input'), '482913');
  await screen.findByRole('header', { name: 'Before we save your plan' });
  for (const box of screen.getAllByRole('checkbox').slice(0, 3)) await user.press(box);
  await user.press(screen.getByRole('button', { name: 'Continue' }));
}

describe('error_shown on sign-in', () => {
  it('P-Phone: a refused send', async () => {
    serve('send');
    await toCode(userEvent.setup());
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-Phone', error_code: 'rate_limited', retryable: true },
      ]),
    );
  });

  it('P-Phone: a number that is not valid is a form check, not an error event', async () => {
    serve('send');
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await user.type(screen.getByTestId('phone-input'), '123');
    await user.press(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText(/10-digit/)).toBeOnTheScreen();
    expect(shown()).toEqual([]);
  });

  it('P-OTP: a wrong code', async () => {
    serve('verify');
    const user = userEvent.setup();
    await toCode(user);
    await user.type(await screen.findByTestId('otp-input'), '482913');
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-OTP', error_code: 'otp_invalid', retryable: false },
      ]),
    );
  });

  it('P-Consent: the account could not be made', async () => {
    serve('consents');
    await toConsents(userEvent.setup());
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-Consent', error_code: 'service_unavailable', retryable: true },
      ]),
    );
  });

  it('P-Name: the name could not be saved', async () => {
    serve('profile');
    const user = userEvent.setup();
    await toConsents(user);
    await user.type(await screen.findByTestId('name-input'), 'Asha Rao');
    await user.press(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-Name', error_code: 'internal_error', retryable: true },
      ]),
    );
  });
});
