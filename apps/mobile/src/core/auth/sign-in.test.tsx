import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { openBrowserAsync } from 'expo-web-browser';
import { BackHandler, Keyboard } from 'react-native';

import { platformFetch } from '@/core/api/platform-fetch';
import { markIntroSeen } from '@/features/intro/model/introSeen';
import { clearDraft, saveDraft } from '@/features/quiz/model/draft-store';

import { clearPendingReferral, savePendingReferral } from './referral';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(async () => ({})) }));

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
          // 400 as built (contract verifyOtp; consents.md §12 C3).
          return reply(400, { error: { code: 'consents_required', message: 'Consents needed.' } });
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
      case '/config':
        return reply(200, {
          configVersion: 1,
          flags: { plusEnabled: false, partnerProductsEnabled: false },
          minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
          values: {
            'consent.terms_privacy.version': '1.0',
            'consent.account_updates.version': '1.0',
            'consent.marketing.version': '1.0',
          },
        });
      default:
        return reply(404, { error: { code: 'not_found', message: 'Not found.' } });
    }
  });
  return calls;
}

const AGE = "I'm 18 or older.";
const TERMS =
  'I agree to the Terms of Use, and I consent to PaisaRoll using my details as described above.';
const UPDATES =
  'Send me account messages, like login codes and security alerts, by SMS and WhatsApp.';
const HINT = "Tick all three to continue: I'm 18 or older, the Terms of Use, and account messages.";
const MARKETING =
  'Send me PaisaRoll news about new features by SMS, WhatsApp, push or email. You can stop any time.';

async function tickRequired(user: ReturnType<typeof userEvent.setup>) {
  for (const name of [AGE, TERMS, UPDATES]) {
    await user.press(screen.getByRole('checkbox', { name }));
  }
}

async function enterPhoneAndCode(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByTestId('phone-input'), '98765 43210');
  await user.press(screen.getByRole('button', { name: 'Send code' }));
  expect(await screen.findByRole('header', { name: 'Enter the code' })).toBeOnTheScreen();
  expect(screen.getByText('We sent it to +91 98765 43210.')).toBeOnTheScreen();
  await user.type(screen.getByTestId('otp-input'), '482913');
}

describe('sign-in', () => {
  // These walk the whole flow through user events; under a full parallel test run they can pass
  // Jest's 5-second default. Nothing they check changes.
  jest.setTimeout(15_000);

  afterEach(() => {
    (platformFetch as jest.Mock).mockReset();
    clearPendingReferral();
  });

  it('Enter in the invite code waits for the ticks, as Continue does', async () => {
    savePendingReferral('asha2345');
    const calls = fakeApi({ isNewUser: true });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await enterPhoneAndCode(user);
    const verified = () => calls.filter((c) => c.path === '/auth/otp/verify').length;
    await fireEvent(await screen.findByTestId('invite-input'), 'submitEditing');
    expect(verified()).toBe(1);
    await tickRequired(user);
    await fireEvent(screen.getByTestId('invite-input'), 'submitEditing');
    expect(
      await screen.findByRole('header', { name: 'What should we call you?' }),
    ).toBeOnTheScreen();
    expect(verified()).toBe(2);
  });

  it('new user: code, then the notice and ticks with the invite pre-filled, then name', async () => {
    savePendingReferral('asha2345');
    const calls = fakeApi({ isNewUser: true });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });

    await enterPhoneAndCode(user);
    expect(
      await screen.findByRole('header', { name: 'Before we save your plan' }),
    ).toBeOnTheScreen();
    expect(calls.find((c) => c.path === '/auth/otp/send')?.body).toMatchObject({
      phone: '+919876543210',
      purpose: 'login',
      channel: 'sms',
    });

    // Nothing is pre-ticked; Continue waits for all three required ticks, and says so.
    const next = screen.getByRole('button', { name: 'Continue' });
    expect(next).toBeDisabled();
    for (const box of screen.getAllByRole('checkbox')) expect(box).not.toBeChecked();
    expect(screen.getByText(HINT)).toBeOnTheScreen();
    // The invite code from the link is applied and shown.
    expect(screen.getByTestId('invite-input')).toHaveDisplayValue('ASHA2345');
    expect(screen.getByText('Invite code applied: ASHA2345')).toBeOnTheScreen();

    await tickRequired(user);
    expect(screen.queryByText(HINT)).not.toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Continue' }));

    expect(
      await screen.findByRole('header', { name: 'What should we call you?' }),
    ).toBeOnTheScreen();
    const verifies = calls.filter((c) => c.path === '/auth/otp/verify');
    expect(verifies).toHaveLength(2);
    expect(verifies[1]!.body).toMatchObject({
      code: '482913',
      otpRequestId: REQUEST_ID,
      referralCode: 'ASHA2345',
      ageConfirmed: true,
      // Versions from GET /config (consents.md §5), in the language shown.
      consents: [
        { type: 'terms_privacy', documentVersion: '1.0', locale: 'en' },
        { type: 'account_updates', documentVersion: '1.0', locale: 'en' },
      ],
    });

    await user.type(screen.getByTestId('name-input'), 'Asha Rao');
    await user.press(screen.getByRole('button', { name: 'Continue' }));
    // No finished quiz on the phone (the skip path): P-Setup next (journeys J2 step 3).
    await waitFor(() => expect(screen).toHavePathname('/setup'));
    expect(calls.find((c) => c.method === 'PATCH' && c.path === '/me')?.body).toEqual({
      name: 'Asha Rao',
    });
  });

  it('new user with a finished quiz on the phone: Home after the name, which saves the plan (J1)', async () => {
    await saveDraft({ answers: {} as never, step: 5, finished: true });
    fakeApi({ isNewUser: true });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await enterPhoneAndCode(user);
    await tickRequired(user);
    await user.press(await screen.findByRole('button', { name: 'Continue' }));
    await user.type(await screen.findByTestId('name-input'), 'Asha Rao');
    await user.press(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(screen).toHavePathname('/'));
    await clearDraft();
  });

  it('skip path from the intro: sign-in leaves nothing under P-Setup but Home (J2 steps 3–4)', async () => {
    fakeApi({ isNewUser: true });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/intro' });
    await act(async () => router.push('/phone'));
    await enterPhoneAndCode(user);
    await tickRequired(user);
    await user.press(await screen.findByRole('button', { name: 'Continue' }));
    await user.type(await screen.findByTestId('name-input'), 'Asha Rao');
    await user.press(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(screen).toHavePathname('/setup'));
    // Later or Close on the suggested goal, or back from P-Setup, lands on Home, not the intro.
    await act(async () => router.back());
    await waitFor(() => expect(screen).toHavePathname('/'));
  });

  it('new user who left the quiz part-way: P-Setup after the name (J2 step 3)', async () => {
    await saveDraft({ answers: {} as never, step: 2, finished: false });
    fakeApi({ isNewUser: true });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await enterPhoneAndCode(user);
    await tickRequired(user);
    await user.press(await screen.findByRole('button', { name: 'Continue' }));
    await user.type(await screen.findByTestId('name-input'), 'Asha Rao');
    await user.press(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(screen).toHavePathname('/setup'));
    await clearDraft();
  });

  it('Continue stays off without the "I\'m 18 or older" tick', async () => {
    fakeApi({ isNewUser: true });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await enterPhoneAndCode(user);
    await screen.findByRole('header', { name: 'Before we save your plan' });
    await user.press(screen.getByRole('checkbox', { name: TERMS }));
    await user.press(screen.getByRole('checkbox', { name: UPDATES }));
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    expect(screen.getByText(HINT)).toBeOnTheScreen();
  });

  it('unticking "I\'m 18 or older" says who PaisaRoll is for, and blocks Continue (consents.md §9)', async () => {
    const calls = fakeApi({ isNewUser: true });
    const user = userEvent.setup();
    const ADULTS_ONLY = 'PaisaRoll is for people 18 and over.';
    await renderRouter(APP, { initialUrl: '/phone' });
    await enterPhoneAndCode(user);
    await screen.findByRole('header', { name: 'Before we save your plan' });
    // Not shown to someone who hasn't answered yet.
    expect(screen.queryByText(ADULTS_ONLY)).not.toBeOnTheScreen();

    await tickRequired(user);
    await user.press(screen.getByRole('checkbox', { name: AGE }));
    expect(screen.getByText(ADULTS_ONLY)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    // No account: only the first verify, which carried no consents, was sent.
    expect(calls.filter((c) => c.path === '/auth/otp/verify')).toHaveLength(1);

    await user.press(screen.getByRole('checkbox', { name: AGE }));
    expect(screen.queryByText(ADULTS_ONLY)).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  it('the notice carries the rest of consents.md §4.1: every data row, the processors, and the ways to withdraw, use rights and complain (§11)', async () => {
    fakeApi({ isNewUser: true });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await enterPhoneAndCode(user);
    await screen.findByRole('header', { name: 'Before we save your plan' });
    for (const text of [
      'Your salary, expenses, savings, investments, loans and insurance answers ("Not sure" is fine)',
      'Phone details (model, system, app version, an app-made device ID) and network address',
      "Your net-banking password, card PINs, UPI PINs, your SMS, contacts, photos or your phone's location.",
      /Login codes: MSG91, WhatsApp/,
      /Notifications: Expo, Google, Apple/,
      /Crash reports: Sentry, without your name or number/,
      /withdraw consent at any time/,
      /you can see, correct, download or delete your data/,
      /complain to the Data Protection Board of India/,
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
  });

  it('shows every row of the notice, and opens the documents in the in-app browser', async () => {
    fakeApi({ isNewUser: true });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await enterPhoneAndCode(user);
    await screen.findByRole('header', { name: 'Before we save your plan' });

    for (const heading of [
      'What we use, and why',
      'What we never ask for',
      'Where your data goes',
      'How long',
      'Your choices',
      'Questions or complaints',
    ]) {
      expect(screen.getByRole('header', { name: heading })).toBeOnTheScreen();
    }
    for (const what of [
      'Your mobile number',
      'Your name',
      'Your email, only if you add it',
      'Your age and city',
      'Spends, income, balance, goals and bills you add',
      'Coins, streaks, badges and referral codes',
    ]) {
      expect(screen.getByText(what)).toBeOnTheScreen();
    }

    await user.press(screen.getByRole('link', { name: 'Read the Terms of Use' }));
    await user.press(screen.getByRole('link', { name: 'Read the Privacy Policy' }));
    expect(openBrowserAsync).toHaveBeenNthCalledWith(1, 'https://paisaroll.com/terms');
    expect(openBrowserAsync).toHaveBeenNthCalledWith(2, 'https://paisaroll.com/privacy');
  });

  it('the invite code never blocks sign-up; marketing is sent only when ticked', async () => {
    const calls = fakeApi({ isNewUser: true });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await enterPhoneAndCode(user);
    await screen.findByRole('header', { name: 'Before we save your plan' });

    // Collapsed when no link or referrer carried a code.
    expect(screen.queryByTestId('invite-input')).not.toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Have an invite code?' }));
    await user.type(screen.getByTestId('invite-input'), 'no!');
    await fireEvent(screen.getByTestId('invite-input'), 'blur');
    expect(
      screen.getByText("That code didn't work. You can carry on without it."),
    ).toBeOnTheScreen();

    await tickRequired(user);
    await user.press(screen.getByRole('checkbox', { name: MARKETING }));
    await user.press(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('header', { name: 'What should we call you?' });

    const signUp = calls.filter((c) => c.path === '/auth/otp/verify')[1]!.body!;
    expect(signUp.referralCode).toBeUndefined();
    expect((signUp.consents as { type: string }[]).map((c) => c.type)).toEqual([
      'terms_privacy',
      'account_updates',
      'marketing',
    ]);
  });

  it('the invite field trims, upper-cases and keeps 8 characters of a pasted code', async () => {
    const calls = fakeApi({ isNewUser: true });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await enterPhoneAndCode(user);
    await screen.findByRole('header', { name: 'Before we save your plan' });

    await user.press(screen.getByRole('button', { name: 'Have an invite code?' }));
    await user.paste(screen.getByTestId('invite-input'), '  xyzw6789q ');
    expect(screen.getByTestId('invite-input')).toHaveDisplayValue('XYZW6789');
    await fireEvent(screen.getByTestId('invite-input'), 'blur');
    expect(screen.queryByText("That code didn't work. You can carry on without it.")).toBeNull();

    await tickRequired(user);
    await user.press(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('header', { name: 'What should we call you?' });
    expect(calls.filter((c) => c.path === '/auth/otp/verify')[1]!.body).toMatchObject({
      referralCode: 'XYZW6789',
    });
  });

  it("the name step can't go back to the used code", async () => {
    const listen = jest.spyOn(BackHandler, 'addEventListener');
    fakeApi({ isNewUser: true });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await enterPhoneAndCode(user);
    await screen.findByRole('header', { name: 'Before we save your plan' });
    await tickRequired(user);
    await user.press(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('header', { name: 'What should we call you?' });

    // Android hardware back: the name step's handler, registered last, consumes the press.
    const handlers = listen.mock.calls.filter(([event]) => event === 'hardwareBackPress');
    const latest = handlers.at(-1)![1] as () => boolean;
    let consumed = false;
    await act(async () => {
      consumed = latest();
    });
    expect(consumed).toBe(true);
    expect(screen).toHavePathname('/profile');
    listen.mockRestore();
  });

  it('a pasted "+91 98765 43210" is kept whole', async () => {
    const calls = fakeApi({ isNewUser: false });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    const field = screen.getByTestId('phone-input');
    expect(field.props.maxLength).toBeUndefined(); // the native cap would cut a paste short
    await user.paste(field, '+91 98765 43210');
    expect(field).toHaveDisplayValue('9876543210');
    await user.press(screen.getByRole('button', { name: 'Send code' }));
    await screen.findByRole('header', { name: 'Enter the code' });
    expect(calls.find((c) => c.path === '/auth/otp/send')!.body?.phone).toBe('+919876543210');

    const code = screen.getByTestId('otp-input');
    expect(code.props.maxLength).toBeUndefined();
    await user.paste(code, '482 913');
    await waitFor(() => expect(calls.some((c) => c.path === '/auth/otp/verify')).toBe(true));
    expect(calls.find((c) => c.path === '/auth/otp/verify')!.body?.code).toBe('482913');
  });

  it('returning user: straight to Home, never sees consents', async () => {
    const calls = fakeApi({ isNewUser: false });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await enterPhoneAndCode(user);
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(
      screen.queryByRole('header', { name: 'Before we save your plan' }),
    ).not.toBeOnTheScreen();
    expect(calls.filter((c) => c.path === '/auth/otp/verify')).toHaveLength(1);
  });

  it('a right code closes the keyboard, so it never covers Home (seen in the J18 nightly)', async () => {
    fakeApi({ isNewUser: false });
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await user.type(screen.getByTestId('phone-input'), '98765 43210');
    await user.press(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByRole('header', { name: 'Enter the code' })).toBeOnTheScreen();
    dismiss.mockClear();
    await user.type(screen.getByTestId('otp-input'), '482913');
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(dismiss).toHaveBeenCalled();
    dismiss.mockRestore();
  });

  it('the first step can always be closed (no forced sign-in)', async () => {
    fakeApi({ isNewUser: false });
    markIntroSeen();
    await renderRouter(APP, { initialUrl: '/phone' });
    await userEvent.setup().press(screen.getByRole('button', { name: 'Close' }));
    // Signed out, Home hands over to P-Welcome (PRD §4.2).
    await waitFor(() => expect(screen).toHavePathname('/welcome'));
  });

  it('an invalid number shows how to fix it and sends nothing', async () => {
    const calls = fakeApi({ isNewUser: false });
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/phone' });
    await user.type(screen.getByTestId('phone-input'), '12345');
    await user.press(screen.getByRole('button', { name: 'Send code' }));
    expect(screen.getByText('Enter a valid 10-digit mobile number')).toBeOnTheScreen();
    // No code is sent (the app's launch-time GET /config is the only call).
    expect(calls.filter((c) => c.path.startsWith('/auth'))).toHaveLength(0);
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
