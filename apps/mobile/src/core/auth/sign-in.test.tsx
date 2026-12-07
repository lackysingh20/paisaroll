import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { platformFetch } from '@/core/api/platform-fetch';

import { clearPendingReferral, savePendingReferral } from './referral';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const APP = './src/app';
const REQUEST_ID = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';

interface Call {
  method: string;
  path: string;
  body: Record<string, unknown> | null;
}

function fakeApi(opts: { isNewUser: boolean; wrongCode?: boolean; resendAfterSeconds?: number }) {
  const calls: Call[] = [];
  const reply = (status: number, body: unknown) => Response.json(body, { status });
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    const body =
      req.method === 'GET' ? null : ((await req.json().catch(() => null)) as Call['body']);
    calls.push({ method: req.method, path, body });
    switch (path) {
      case '/auth/otp/send':
        return reply(202, {
          otpRequestId: REQUEST_ID,
          channel: body?.channel,
          expiresInSeconds: 300,
          resendAfterSeconds: opts.resendAfterSeconds ?? 30,
        });
      case '/auth/otp/verify':
        if (opts.wrongCode) {
          return reply(400, {
            error: {
              code: 'otp_invalid',
              message: "That code isn't right. Check the SMS and try again.",
            },
          });
        }
        if (opts.isNewUser && (body?.consents as unknown[]).length === 0) {
          return reply(422, { error: { code: 'consents_required', message: 'Consents needed.' } });
        }
        return reply(200, {
          tokens: {
            accessToken: 'a',
            accessTokenExpiresInSeconds: 1800,
            refreshToken: 'r',
            refreshTokenExpiresInSeconds: 2592000,
          },
          user: {
            id: REQUEST_ID,
            phoneMasked: '+91 ••••• ••210',
            name: opts.isNewUser ? null : 'Asha',
            email: null,
            referralCode: 'NEW123',
            createdAt: '2026-12-06T10:00:00+05:30',
            onboarding: { quizCompleted: false, trackerSetUp: false },
          },
          isNewUser: opts.isNewUser,
        });
      case '/me':
        return reply(200, {});
      default:
        return reply(404, { error: { code: 'not_found', message: 'Not found.' } });
    }
  });
  return calls;
}

async function enterPhoneAndCode(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByTestId('phone-input'), '98765 43210');
  await user.press(screen.getByRole('button', { name: 'Send code' }));
  expect(await screen.findByRole('header', { name: 'Enter the code' })).toBeOnTheScreen();
  expect(screen.getByText('We sent it to +91 98765 43210.')).toBeOnTheScreen();
  await user.type(screen.getByTestId('otp-input'), '482913');
}

describe('sign-in', () => {
  afterEach(() => {
    (platformFetch as jest.Mock).mockReset();
    clearPendingReferral();
  });

  it('new user: code, then consents with the referral pre-filled, then name', async () => {
    savePendingReferral('asha12');
    const calls = fakeApi({ isNewUser: true });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });

    await enterPhoneAndCode(user);
    expect(await screen.findByRole('header', { name: 'Before we start' })).toBeOnTheScreen();
    expect(calls.find((c) => c.path === '/auth/otp/send')?.body).toMatchObject({
      phone: '+919876543210',
      purpose: 'login',
      channel: 'sms',
    });

    // Required boxes start unticked and gate the button.
    const agree = screen.getByRole('button', { name: 'Agree and continue' });
    expect(agree).toBeDisabled();
    for (const box of screen.getAllByRole('checkbox')) expect(box).not.toBeChecked();
    expect(screen.getByTestId('referral-input')).toHaveDisplayValue('ASHA12');

    await user.press(
      screen.getByRole('checkbox', { name: 'I agree to the Terms and Privacy Policy' }),
    );
    await user.press(
      screen.getByRole('checkbox', { name: 'Send me account updates on SMS and WhatsApp' }),
    );
    await user.press(screen.getByRole('button', { name: 'Agree and continue' }));

    expect(
      await screen.findByRole('header', { name: 'What should we call you?' }),
    ).toBeOnTheScreen();
    const verifies = calls.filter((c) => c.path === '/auth/otp/verify');
    expect(verifies).toHaveLength(2);
    expect(verifies[1]!.body).toMatchObject({
      code: '482913',
      otpRequestId: REQUEST_ID,
      referralCode: 'ASHA12',
      consents: [
        { type: 'terms_privacy', documentVersion: '2026-12-01' },
        { type: 'account_updates', documentVersion: '2026-12-01' },
      ],
    });

    await user.type(screen.getByTestId('name-input'), 'Asha Rao');
    await user.press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(calls.find((c) => c.method === 'PATCH' && c.path === '/me')?.body).toEqual({
      name: 'Asha Rao',
    });
  });

  it('returning user: straight to Home, never sees consents', async () => {
    const calls = fakeApi({ isNewUser: false });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await enterPhoneAndCode(user);
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(screen.queryByRole('header', { name: 'Before we start' })).not.toBeOnTheScreen();
    expect(calls.filter((c) => c.path === '/auth/otp/verify')).toHaveLength(1);
  });

  it('the first step can always be closed (no forced sign-in)', async () => {
    fakeApi({ isNewUser: false });
    await renderRouter(APP, { initialUrl: '/phone' });
    await userEvent.setup().press(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen).toHavePathname('/'));
  });

  it('an invalid number shows how to fix it and sends nothing', async () => {
    const calls = fakeApi({ isNewUser: false });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await user.type(screen.getByTestId('phone-input'), '12345');
    await user.press(screen.getByRole('button', { name: 'Send code' }));
    expect(screen.getByText('Enter a valid 10-digit mobile number')).toBeOnTheScreen();
    expect(calls).toHaveLength(0);
  });

  it("a wrong code shows the server's kind message", async () => {
    fakeApi({ isNewUser: false, wrongCode: true });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await enterPhoneAndCode(user);
    expect(
      await screen.findByText("That code isn't right. Check the SMS and try again."),
    ).toBeOnTheScreen();
    expect(screen).toHavePathname('/otp');
  });

  it('offers WhatsApp after the second resend', async () => {
    const calls = fakeApi({ isNewUser: false, resendAfterSeconds: 0 });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await user.type(screen.getByTestId('phone-input'), '9876543210');
    await user.press(screen.getByRole('button', { name: 'Send code' }));
    await screen.findByRole('header', { name: 'Enter the code' });

    expect(
      screen.queryByRole('button', { name: 'Get the code on WhatsApp' }),
    ).not.toBeOnTheScreen();
    await user.press(await screen.findByRole('button', { name: 'Resend code' }));
    expect(
      screen.queryByRole('button', { name: 'Get the code on WhatsApp' }),
    ).not.toBeOnTheScreen();
    await user.press(await screen.findByRole('button', { name: 'Resend code' }));
    await user.press(await screen.findByRole('button', { name: 'Get the code on WhatsApp' }));

    const sends = calls.filter((c) => c.path === '/auth/otp/send');
    expect(sends.map((c) => c.body?.channel)).toEqual(['sms', 'sms', 'sms', 'whatsapp']);
  });
});
