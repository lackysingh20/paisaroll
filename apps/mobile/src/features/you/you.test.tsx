import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { getPermissionsAsync, requestPermissionsAsync } from 'expo-notifications';
import { openBrowserAsync } from 'expo-web-browser';
import { renderRouter } from 'expo-router/testing-library';
import { Linking, Share } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { hapticsEnabled } from '@/core/prefs';
import { track } from '@/core/telemetry';
import { markIntroSeen } from '@/features/intro/model/introSeen';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

import { resetMemoryCacheForTests } from '../spends/data/remote';
import { resetToastForTests } from '../spends/ui/Toast';
import { rememberExport } from './data/account';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('@/core/telemetry/analytics', () => ({
  ...jest.requireActual<object>('@/core/telemetry/analytics'),
  track: jest.fn(),
}));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
}));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(async () => ({})) }));

const APP = './src/app';
// 12:00 IST on 20 Dec 2026.
const NOW = Date.UTC(2026, 11, 20, 6, 30);
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const OTP_ID = '0193a1b2-0000-7000-8000-0000000000aa';

const ME = {
  id: USER,
  phoneMasked: '+91 ••••• ••210',
  name: 'Priya Sharma',
  email: 'priya@example.com',
  referralCode: 'AB12CD34',
  createdAt: '2026-12-01T10:00:00+05:30',
  onboarding: { quizCompleted: true, trackerSetUp: true },
};

const CONFIG = {
  configVersion: 1,
  flags: { plusEnabled: false, partnerProductsEnabled: false },
  minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
  values: {
    'consent.reminders.version': '1.0',
    'consent.analytics.version': '1.1',
    'consent.parser_improvement.version': '1.0',
    'consent.marketing.version': '1.0',
    'support.whatsapp': '+91 98000 00001',
    'support.phone': '+91 98000 00002',
  },
};

const consent = (type: string, status: 'granted' | 'withdrawn', version = '1.0') => ({
  type,
  status,
  documentVersion: version,
  updatedAt: '2026-12-05T18:30:00+05:30',
});

const CONSENTS = [
  consent('terms_privacy', 'granted'),
  consent('account_updates', 'granted'),
  consent('reminders', 'granted'),
  consent('analytics', 'granted', '1.1'),
  consent('parser_improvement', 'withdrawn'),
  consent('marketing', 'withdrawn'),
];

const PREFS = {
  daily: true,
  dailyTime: '21:00',
  bills: true,
  salaryDay: true,
  checkin: true,
  goalsLevels: true,
  coinsInvites: false,
};

type Handler = (req: Request) => Response | Promise<Response> | 'network';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const fail = (status: number, code: string, message: string) =>
  json(status, { error: { code, message } });

let sent: { route: string; body: unknown }[] = [];

function serve(routes: Record<string, Handler>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const route = `${req.method} ${new URL(req.url).pathname}`;
    const text = req.method === 'GET' ? '' : await req.clone().text();
    sent.push({ route, body: text ? JSON.parse(text) : null });
    const handler =
      routes[route] ??
      (route === 'GET /config'
        ? () => json(200, CONFIG)
        : route === 'GET /me'
          ? () => json(200, ME)
          : undefined);
    const res = handler ? await handler(req) : new Response(null, { status: 404 });
    if (res === 'network') throw new TransportError('network');
    return res;
  });
}

const writes = (route: string) => sent.filter((s) => s.route === route).map((s) => s.body);
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  sent = [];
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  resetToastForTests();
  (track as jest.Mock).mockClear();
  // The config the phone kept from an earlier launch, so notice versions are known at once.
  createMMKV({ id: 'paisaroll.config' }).set('appConfig.v1', JSON.stringify(CONFIG));
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: USER,
  });
});

afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  await createSecureTokenStore().clear();
});

/** Types a number and a code into an OtpForm, as the user would. */
async function passOtp(prefix: string, phone = '9876543210') {
  await user().type(screen.getByTestId(`${prefix}-phone`), phone);
  await user().press(screen.getByTestId(`${prefix}-send-code`));
  await user().type(await screen.findByTestId(`${prefix}-code`), '123456');
  await user().press(screen.getByTestId(`${prefix}-submit`));
}

const otpSent = () =>
  json(202, {
    otpRequestId: OTP_ID,
    channel: 'sms',
    expiresInSeconds: 300,
    resendAfterSeconds: 30,
  });

describe('P-You (PRD §10.2)', () => {
  it('shows the profile card, every row in order, and the version and support ID', async () => {
    serve({});
    await renderRouter(APP, { initialUrl: '/you' });
    const card = await screen.findByTestId('you-profile-card');
    expect(within(card).getByText('Priya Sharma')).toBeOnTheScreen();
    expect(within(card).getByText('+91 ••••• ••210')).toBeOnTheScreen();
    expect(within(card).getByText('priya@example.com')).toBeOnTheScreen();
    const rows = screen.getAllByTestId(/^you-(row|haptics)-/).map((r) => r.props.testID);
    expect(rows).toEqual([
      'you-row-level',
      'you-row-plan-inputs',
      'you-row-salary',
      'you-row-goals',
      'you-row-bills',
      'you-row-categories',
      'you-row-rewards',
      'you-row-invite',
      'you-row-reminders',
      'you-haptics-switch',
      'you-row-appearance',
      'you-row-privacy',
      'you-row-help',
      'you-row-emi',
      'you-row-legal',
    ]);
    expect(screen.getByTestId('you-row-appearance')).toHaveAccessibleName(
      'Appearance, Follows your phone',
    );
    expect(screen.getByTestId('you-footer')).toHaveTextContent(
      'Version 1.0.0 · Support ID 6C7D8E9F',
    );
    expect(screen.getByTestId('you-footer')).toHaveAccessibleName(
      'Version 1.0.0. Support ID 6 C 7 D 8 E 9 F',
    );
  });

  it('three groups with a heading each, and an icon tile on every row (interaction-pass YO1)', async () => {
    serve({});
    await renderRouter(APP, { initialUrl: '/you' });
    await screen.findByTestId('you-row-level');
    const groups = ['you-group-money', 'you-group-habits', 'you-group-app'].map((id) =>
      screen.getByTestId(id),
    );
    expect(groups.map((g) => within(g).getByRole('header').props.children)).toEqual([
      'Your money',
      'Habits',
      'App',
    ]);
    const rowsIn = (group: (typeof groups)[number]) =>
      within(group)
        .getAllByTestId(/^you-(row|haptics)-/)
        .map((r) => r.props.testID);
    expect(rowsIn(groups[0]!)).toEqual([
      'you-row-level',
      'you-row-plan-inputs',
      'you-row-salary',
      'you-row-goals',
      'you-row-bills',
      'you-row-categories',
    ]);
    expect(rowsIn(groups[1]!)).toEqual(['you-row-rewards', 'you-row-invite', 'you-row-reminders']);
    expect(rowsIn(groups[2]!)).toEqual([
      'you-haptics-switch',
      'you-row-appearance',
      'you-row-privacy',
      'you-row-help',
      'you-row-emi',
      'you-row-legal',
    ]);
    for (const key of [
      'level',
      'plan-inputs',
      'salary',
      'goals',
      'bills',
      'categories',
      'rewards',
      'invite',
      'reminders',
      'haptics',
      'appearance',
      'privacy',
      'help',
      'emi',
      'legal',
    ])
      expect(
        screen.getByTestId(`you-icon-${key}`, { includeHiddenElements: true }),
      ).toBeOnTheScreen();
    // The tile is decoration: each row still says only its words.
    expect(screen.getByTestId('you-row-level')).toHaveAccessibleName('Your level');
  });

  it.each([
    ['you-row-emi', '/tools/emi'],
    ['you-row-salary', '/you/salary'],
    ['you-row-plan-inputs', '/plan/inputs'],
    ['you-row-level', '/level'],
    ['you-row-bills', '/bills'],
    ['you-row-privacy', '/you/privacy'],
  ])('%s opens the screen that already exists at %s', async (row, path) => {
    serve({});
    const router = await renderRouter(APP, { initialUrl: '/you' });
    await user().press(await screen.findByTestId(row));
    await waitFor(() => expect(router).toHavePathname(path));
  });

  // WS7 request: the row lands on P-Setup's edit mode with the saved salary and date.
  it('Salary and salary date opens the salary edit screen with what was saved', async () => {
    serve({
      'GET /tracker/profile': () =>
        json(200, {
          salaryDay: 1,
          nextSalaryDay: null,
          balance: { amountPaise: 2_000_000, updatedAt: new Date().toISOString() },
          trackingSince: '2026-12-01',
          setUpAt: new Date().toISOString(),
        }),
      'GET /profile/financial': () =>
        json(200, {
          version: 1,
          answers: { salary: { status: 'known', value: 5_000_000 } },
          updatedAt: new Date().toISOString(),
        }),
    });
    await renderRouter(APP, { initialUrl: '/you' });
    const row = await screen.findByTestId('you-row-salary');
    expect(row).toHaveAccessibleName(/Salary and salary date/);
    await user().press(row);
    expect(await screen.findByTestId('salary-edit-salary')).toBeOnTheScreen();
    expect(screen.getByTestId('salary-edit-day')).toBeOnTheScreen();
  });

  it('the haptics switch is saved on the phone and tracked', async () => {
    serve({});
    await renderRouter(APP, { initialUrl: '/you' });
    const haptics = await screen.findByTestId('you-haptics-switch');
    expect(haptics).toBeChecked();
    await user().press(haptics);
    expect(haptics).not.toBeChecked();
    expect(hapticsEnabled()).toBe(false);
    expect(track).toHaveBeenCalledWith('haptics_toggled', { enabled: false });
  });

  it('Log out asks first, then signs out this phone', async () => {
    serve({ 'POST /auth/logout': () => new Response(null, { status: 204 }) });
    const router = await renderRouter(APP, { initialUrl: '/you' });
    await user().press(await screen.findByTestId('you-log-out'));
    await user().press(await screen.findByTestId('you-log-out-cancel'));
    expect(await createSecureTokenStore().load()).not.toBeNull();
    await user().press(screen.getByTestId('you-log-out'));
    await user().press(await screen.findByTestId('you-log-out-confirm'));
    await waitFor(async () => expect(await createSecureTokenStore().load()).toBeNull());
    expect(track).toHaveBeenCalledWith('logged_out', { reason: 'user' });
    // Signed out, the app returns to the start (useLeaveWhenSignedOut).
    await waitFor(() => expect(router).not.toHavePathname('/you'));
  });

  it('Log out names a waiting goal deposit as a change, not an entry', async () => {
    const outbox = createMemoryOutbox({ now: () => Date.now() });
    resetEntriesOutboxForTests(outbox);
    outbox.queueDeposit({
      id: '0193a1b2-0000-7000-8000-0000000000d1',
      goalId: '0193a1b2-0000-7000-8000-0000000000a1',
      amountPaise: 50_000,
      depositDate: '2026-12-20',
      recordedAt: Date.now(),
    });
    await renderRouter(APP, { initialUrl: '/you' });
    await user().press(await screen.findByTestId('you-log-out'));
    const sheet = await screen.findByTestId('you-log-out-sheet');
    expect(
      within(sheet).getByText(
        /1 change hasn’t synced yet\. Logging out now removes it from this phone\./,
      ),
    ).toBeOnTheScreen();
    expect(within(sheet).queryByText(/entr(y|ies)/)).toBeNull();
  });
});

describe('P-ProfileEdit and P-PhoneChange (PRD §10.3)', () => {
  it('checks the name and email on Save, then saves them', async () => {
    let me = ME;
    serve({
      'GET /me': () => json(200, me),
      'PATCH /me': async (req) => {
        me = { ...ME, ...(await req.json()) };
        return json(200, me);
      },
    });
    const router = await renderRouter(APP, { initialUrl: '/you' });
    await user().press(await screen.findByTestId('you-profile-edit'));
    const name = await screen.findByTestId('profile-name');
    await user().clear(name);
    await user().type(name, '1');
    await user().clear(screen.getByTestId('profile-email'));
    await user().type(screen.getByTestId('profile-email'), 'priya@');
    await user().press(screen.getByTestId('profile-save'));
    expect(
      await screen.findByText('Use 2 to 50 letters, starting with a letter.'),
    ).toBeOnTheScreen();
    expect(screen.getByText(/Check the email address/)).toBeOnTheScreen();
    expect(writes('PATCH /me')).toEqual([]);

    await user().clear(name);
    await user().type(name, "  Priya D'Souza ");
    await user().clear(screen.getByTestId('profile-email'));
    await user().press(screen.getByTestId('profile-save'));
    await waitFor(() => expect(router).toHavePathname('/you'));
    expect(writes('PATCH /me')).toEqual([{ name: "Priya D'Souza", email: null }]);
    expect(await screen.findByText("Priya D'Souza")).toBeOnTheScreen();
  });

  it('a number on another account is refused in the PRD’s words', async () => {
    serve({
      'POST /auth/otp/send': () => otpSent(),
      'POST /me/phone': () => fail(409, 'phone_in_use', 'In use.'),
    });
    await renderRouter(APP, { initialUrl: '/you/phone' });
    await screen.findByTestId('phone-change-phone');
    await passOtp('phone-change', '9123456789');
    expect(
      await screen.findByText('This number is already linked to an account. Contact support.'),
    ).toBeOnTheScreen();
    expect(writes('POST /auth/otp/send')).toEqual([
      { phone: '+919123456789', purpose: 'phone_change', deviceId: expect.any(String) },
    ]);
    expect(writes('POST /me/phone')).toEqual([
      { phone: '+919123456789', otpRequestId: OTP_ID, code: '123456' },
    ]);
  });
});

describe('P-Reminders (PRD §10.4)', () => {
  function serveReminders(extra: Record<string, Handler> = {}) {
    serve({
      'GET /consents': () => json(200, { consents: CONSENTS }),
      'GET /notification-prefs': () => json(200, PREFS),
      'PUT /notification-prefs': async (req) => json(200, await req.json()),
      ...extra,
    });
  }

  it('turning the master switch off withdraws the reminders consent and confirms it', async () => {
    serveReminders({
      'PUT /consents/reminders': () => json(200, consent('reminders', 'withdrawn')),
    });
    await renderRouter(APP, { initialUrl: '/you/reminders' });
    const master = await screen.findByTestId('reminders-master-switch');
    expect(master).toBeChecked();
    await user().press(master);
    expect(
      await screen.findByText('Reminders are off. You can turn them back on here any time.'),
    ).toBeOnTheScreen();
    expect(writes('PUT /consents/reminders')).toEqual([
      { status: 'withdrawn', documentVersion: '1.0' },
    ]);
    expect(screen.getByTestId('reminders-checkin-switch')).toBeDisabled();
  });

  it('turns reminders on when the user never gave the reminders consent ("Not now")', async () => {
    serveReminders({
      'GET /consents': () =>
        json(200, { consents: CONSENTS.filter((c) => c.type !== 'reminders') }),
      'PUT /consents/reminders': () => json(200, consent('reminders', 'granted')),
    });
    await renderRouter(APP, { initialUrl: '/you/reminders' });
    const master = await screen.findByTestId('reminders-master-switch');
    expect(master).not.toBeChecked();
    await user().press(master);
    await waitFor(() => expect(master).toBeChecked());
    expect(writes('PUT /consents/reminders')).toEqual([
      { status: 'granted', documentVersion: '1.0' },
    ]);
    expect(screen.getByTestId('reminders-checkin-switch')).toBeEnabled();
  });

  it('the time picker offers only 8:00 am to 9:45 pm, and saves the chosen time', async () => {
    serveReminders();
    await renderRouter(APP, { initialUrl: '/you/reminders' });
    const time = await screen.findByTestId('reminders-daily-time');
    expect(time).toHaveAccessibleName('Remind me at, 9:00 pm');
    await user().press(time);
    const sheet = await screen.findByTestId('reminders-time-sheet');
    expect(within(sheet).getByTestId('reminders-time-0800')).toBeOnTheScreen();
    expect(within(sheet).getByTestId('reminders-time-2145')).toBeOnTheScreen();
    expect(within(sheet).queryByTestId('reminders-time-2200')).toBeNull();
    expect(within(sheet).queryByTestId('reminders-time-0745')).toBeNull();
    await user().press(within(sheet).getByTestId('reminders-time-0830'));
    await waitFor(() =>
      expect(writes('PUT /notification-prefs')).toEqual([{ ...PREFS, dailyTime: '08:30' }]),
    );
    expect(track).toHaveBeenCalledWith('reminder_changed', {
      reminder: 'daily',
      enabled: true,
      time_slot: '08:30',
    });
  });

  it('a switch change offline says it needs internet and stays as it was', async () => {
    serveReminders({ 'PUT /notification-prefs': () => 'network' });
    await renderRouter(APP, { initialUrl: '/you/reminders' });
    const coins = await screen.findByTestId('reminders-coins-invites-switch');
    await user().press(coins);
    expect(
      await screen.findByText('You’re offline. Connect to the internet and try again.'),
    ).toBeOnTheScreen();
    expect(coins).not.toBeChecked();
  });

  it('with notifications off in phone settings, shows the banner with Open settings', async () => {
    (getPermissionsAsync as jest.Mock).mockResolvedValueOnce({
      granted: false,
      canAskAgain: false,
    });
    serveReminders();
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await renderRouter(APP, { initialUrl: '/you/reminders' });
    await user().press(await screen.findByTestId('reminders-open-settings'));
    expect(openSettings).toHaveBeenCalled();
    expect(requestPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe('P-Privacy (PRD §10.5)', () => {
  const STATEMENT = {
    id: '0193a1b2-0000-7000-8000-0000000000bb',
    bank: 'HDFC',
    uploadedAt: '2026-12-10T12:00:00+05:30',
    period: { from: '2026-09-01', to: '2026-11-30' },
    status: 'applied',
  };

  function servePrivacy(extra: Record<string, Handler> = {}) {
    serve({
      'GET /consents': () => json(200, { consents: CONSENTS }),
      'GET /statements': () => json(200, { statements: [STATEMENT] }),
      ...extra,
    });
  }

  it('lists each consent with version and date; required ones offer Delete my account', async () => {
    servePrivacy();
    const router = await renderRouter(APP, { initialUrl: '/you/privacy' });
    const terms = await screen.findByTestId('privacy-consent-terms-privacy');
    expect(terms).toHaveAccessibleName(
      'Terms and privacy, Needed for your account · Version 1.0 · 5 December 2026',
    );
    expect(screen.getByTestId('privacy-consent-analytics-switch')).toBeChecked();
    expect(screen.getByTestId('privacy-consent-marketing-switch')).not.toBeChecked();
    expect(screen.getByText(/never ask for your net-banking password/)).toBeOnTheScreen();
    await user().press(terms);
    expect(
      await screen.findByText(
        'These are needed to run your account. To stop them, delete your account.',
      ),
    ).toBeOnTheScreen();
    await user().press(screen.getByTestId('privacy-required-confirm'));
    await waitFor(() => expect(router).toHavePathname('/you/privacy/delete'));
  });

  it('turning analytics off withdraws it at the published version and confirms (AC1)', async () => {
    servePrivacy({
      'PUT /consents/analytics': () => json(200, consent('analytics', 'withdrawn', '1.1')),
    });
    await renderRouter(APP, { initialUrl: '/you/privacy' });
    await user().press(await screen.findByTestId('privacy-consent-analytics-switch'));
    expect(await screen.findByText(/Analytics is off\./)).toBeOnTheScreen();
    expect(writes('PUT /consents/analytics')).toEqual([
      { status: 'withdrawn', documentVersion: '1.1' },
    ]);
  });

  it('Delete data from this statement asks, then deletes it', async () => {
    servePrivacy({
      [`DELETE /statements/${STATEMENT.id}/data`]: () => new Response(null, { status: 204 }),
    });
    await renderRouter(APP, { initialUrl: '/you/privacy' });
    const row = await screen.findByTestId(`privacy-statement-${STATEMENT.id}`);
    expect(within(row).getByText('HDFC · shared 10 Dec 2026')).toBeOnTheScreen();
    await user().press(within(row).getByTestId(`privacy-statement-delete-${STATEMENT.id}`));
    await user().press(await screen.findByTestId('privacy-statement-delete-confirm'));
    expect(await within(row).findByText('Data deleted')).toBeOnTheScreen();
    expect(within(row).queryByTestId(`privacy-statement-delete-${STATEMENT.id}`)).toBeNull();
  });
});

describe('P-Export (PRD §10.6)', () => {
  const EXPORT = {
    id: '0193a1b2-0000-7000-8000-0000000000cc',
    status: 'queued',
    requestedAt: '2026-12-20T12:00:00+05:30',
    readyBy: '2026-12-23T12:00:00+05:30',
    downloadUrl: null,
    downloadExpiresAt: null,
  };

  it('needs a fresh code sent to the account’s own number, then says when it’ll be ready', async () => {
    serve({
      'POST /auth/otp/send': () => otpSent(),
      'POST /privacy/export': () => json(202, EXPORT),
    });
    await renderRouter(APP, { initialUrl: '/you/privacy/export' });
    await user().press(await screen.findByTestId('export-request'));
    expect(
      screen.getByText(/Type the number on your account \(\+91 ••••• ••210\)/),
    ).toBeOnTheScreen();
    await passOtp('export-otp');
    expect(await screen.findByText('We’ll have it ready within 72 hours.')).toBeOnTheScreen();
    expect(screen.getByText('Ready by 23 Dec 2026')).toBeOnTheScreen();
    expect(writes('POST /auth/otp/send')).toEqual([
      { phone: '+919876543210', purpose: 'export', deviceId: expect.any(String) },
    ]);
    expect(writes('POST /privacy/export')).toEqual([{ otpRequestId: OTP_ID, code: '123456' }]);
    expect(screen.queryByTestId('export-request')).toBeNull();
  });

  it('a number that isn’t the account’s is refused before any code is sent', async () => {
    serve({ 'POST /auth/otp/send': () => fail(403, 'phone_mismatch', 'Mismatch.') });
    await renderRouter(APP, { initialUrl: '/you/privacy/export' });
    await user().press(await screen.findByTestId('export-request'));
    await user().type(screen.getByTestId('export-otp-phone'), '9876543211');
    await user().press(screen.getByTestId('export-otp-send-code'));
    expect(await screen.findByText('That isn’t the number on your account.')).toBeOnTheScreen();
    expect(screen.queryByTestId('export-otp-code')).toBeNull();
  });

  it('a ready export downloads in the app', async () => {
    rememberExport(USER, EXPORT.id);
    const url = 'https://storage.example/export.zip';
    serve({
      [`GET /privacy/export/${EXPORT.id}`]: () =>
        json(200, {
          ...EXPORT,
          status: 'ready',
          downloadUrl: url,
          downloadExpiresAt: '2026-12-27T12:00:00+05:30',
        }),
    });
    await renderRouter(APP, { initialUrl: '/you/privacy/export' });
    expect(await screen.findByText('You can download it until 27 Dec 2026.')).toBeOnTheScreen();
    await user().press(screen.getByTestId('export-download'));
    expect(openBrowserAsync).toHaveBeenCalledWith(url);
    expect(screen.queryByTestId('export-request')).toBeNull();
  });
});

describe('P-Delete (PRD §10.7)', () => {
  it('names a waiting goal deposit as a change, not an entry', async () => {
    const outbox = createMemoryOutbox({ now: () => Date.now() });
    resetEntriesOutboxForTests(outbox);
    outbox.queueDeposit({
      id: '0193a1b2-0000-7000-8000-0000000000d2',
      goalId: '0193a1b2-0000-7000-8000-0000000000a1',
      amountPaise: 50_000,
      depositDate: '2026-12-20',
      recordedAt: Date.now(),
    });
    serve({ 'POST /auth/otp/send': () => otpSent() });
    await renderRouter(APP, { initialUrl: '/you/privacy/delete' });
    expect(await screen.findByTestId('delete-unsynced-warning')).toHaveTextContent(
      '1 change on this phone hasn’t synced yet. It won’t be saved if you delete now.',
    );
  });

  it('warns about unsynced entries, needs a code and a final confirm, then signs out', async () => {
    const outbox = createMemoryOutbox({ now: () => Date.now() });
    resetEntriesOutboxForTests(outbox);
    outbox.markNoSpend('2026-12-20'); // one change waiting to sync
    serve({
      'POST /auth/otp/send': () => otpSent(),
      'POST /privacy/delete': () =>
        json(202, {
          id: '0193a1b2-0000-7000-8000-0000000000dd',
          status: 'scheduled',
          requestedAt: '2026-12-20T12:00:00+05:30',
          scheduledFor: '2027-01-19T00:00:00+05:30',
        }),
    });
    await renderRouter(APP, { initialUrl: '/you/privacy/delete' });
    expect(await screen.findByTestId('delete-unsynced-warning')).toHaveTextContent(
      '1 change on this phone hasn’t synced yet. It won’t be saved if you delete now.',
    );
    await passOtp('delete-otp');
    expect(writes('POST /privacy/delete')).toEqual([]);
    await user().press(await screen.findByTestId('delete-final-confirm'));
    await waitFor(async () => expect(await createSecureTokenStore().load()).toBeNull());
    expect(writes('POST /privacy/delete')).toEqual([{ otpRequestId: OTP_ID, code: '123456' }]);
    expect(track).toHaveBeenCalledWith('logged_out', { reason: 'deleted' });
  });

  it('a deleted account leaves nothing of itself, and P-Welcome says until when to come back', async () => {
    const store = createMMKV({ id: 'paisaroll.you' });
    store.set(`export.v1.${USER}`, 'an export');
    serve({
      'POST /auth/otp/send': () => otpSent(),
      'POST /privacy/delete': () =>
        json(202, {
          id: '0193a1b2-0000-7000-8000-0000000000dd',
          status: 'scheduled',
          requestedAt: '2026-12-20T12:00:00+05:30',
          scheduledFor: '2027-01-19T00:00:00+05:30',
        }),
    });
    markIntroSeen();
    await renderRouter(APP, { initialUrl: '/you/privacy/delete' });
    await screen.findByTestId('delete-otp-phone');
    await passOtp('delete-otp');
    await user().press(await screen.findByTestId('delete-final-confirm'));
    expect(await screen.findByTestId('welcome-deleted-banner')).toHaveTextContent(
      'Your account will be deleted on 19 Jan 2027. Sign in before then to keep it.',
    );
    await waitFor(() => expect(store.getAllKeys()).toEqual([]));
    // The deletion has already ended every session (journeys.md J13).
    expect(writes('POST /auth/logout')).toEqual([]);
  });

  it('Keep my account on the final sheet sends nothing', async () => {
    serve({ 'POST /auth/otp/send': () => otpSent() });
    await renderRouter(APP, { initialUrl: '/you/privacy/delete' });
    await screen.findByTestId('delete-otp-phone');
    await passOtp('delete-otp');
    await user().press(await screen.findByTestId('delete-final-cancel'));
    expect(writes('POST /privacy/delete')).toEqual([]);
    expect(await createSecureTokenStore().load()).not.toBeNull();
  });
});

describe('P-Help and P-FAQ (PRD §10.8)', () => {
  it('WhatsApp carries only the support ID; Call is open 9 am – 9 pm', async () => {
    serve({});
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderRouter(APP, { initialUrl: '/you/help' });
    await user().press(await screen.findByTestId('help-whatsapp'));
    expect(open).toHaveBeenCalledWith(
      `https://wa.me/919800000001?text=${encodeURIComponent('Hi, my PaisaRoll support ID is 6C7D8E9F')}`,
    );
    await user().press(screen.getByTestId('help-call'));
    expect(open).toHaveBeenCalledWith('tel:+919800000002');
    expect(track).toHaveBeenCalledWith('support_contact_tapped', {
      channel: 'call',
      within_hours: true,
    });
    expect(track).toHaveBeenCalledWith('help_opened');
  });

  it('at 10:30 pm, Call shows the hours note and WhatsApp still works (AC5)', async () => {
    jest.setSystemTime(Date.UTC(2026, 11, 20, 17, 0));
    serve({});
    await renderRouter(APP, { initialUrl: '/you/help' });
    expect(await screen.findByTestId('help-call')).toBeDisabled();
    expect(
      // Owner decision E3 (conflict-log 107): "9 am – 9 pm" (copy-style §8).
      screen.getByText('We’re available 9 am – 9 pm. You can still message us on WhatsApp.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('help-whatsapp')).toBeEnabled();
  });

  it('searches the questions and opens an article', async () => {
    serve({});
    const router = await renderRouter(APP, { initialUrl: '/you/help' });
    await user().type(await screen.findByTestId('help-faq-search'), 'delete');
    expect(screen.getAllByTestId(/^help-faq-(?!search)/).map((r) => r.props.testID)).toEqual([
      'help-faq-delete-account',
    ]);
    await user().press(screen.getByTestId('help-faq-delete-account'));
    await waitFor(() => expect(router).toHavePathname('/you/help/delete-account'));
    expect(await screen.findByTestId('faq-answer')).toHaveTextContent(/erased on day 30/);
    expect(track).toHaveBeenCalledWith('faq_opened', { faq_id: 'delete-account' });
  });

  it('an unknown article says so', async () => {
    serve({});
    await renderRouter(APP, { initialUrl: '/you/help/nope' });
    expect(await screen.findByTestId('faq-not-found')).toBeOnTheScreen();
  });
});

describe('P-Legal (PRD §10.9)', () => {
  it('opens each page in the in-app browser and keeps DIS-1 visible', async () => {
    serve({});
    await renderRouter(APP, { initialUrl: '/you/legal' });
    await user().press(await screen.findByTestId('legal-grievance'));
    expect(openBrowserAsync).toHaveBeenCalledWith('https://paisaroll.com/grievance');
    expect(screen.getByTestId('legal-dis-1')).toHaveTextContent(/not a bank, NBFC/);
    expect(screen.getByTestId('legal-version')).toHaveTextContent('Version 1.0.0');
  });
});

describe('P-Referral (PRD §9.8)', () => {
  const REFERRALS = {
    code: 'AB12CD34',
    link: 'https://paisaroll.com/r/AB12CD34',
    rewardCoins: 100,
    rewardedThisMonth: 1,
    counts: { joined: 3, finishingSetup: 1, rewarded: 1, notEligible: 1 },
  };

  it('shows the code, how it works and counts by status, with no names', async () => {
    serve({ 'GET /referrals': () => json(200, REFERRALS) });
    await renderRouter(APP, { initialUrl: '/invite?from=you' });
    expect(await screen.findByTestId('invite-code')).toHaveAccessibleName(
      'Your invite code, A B 1 2 C D 3 4',
    );
    expect(
      screen.getByText(
        'Earn 100 coins when a friend finishes setting up PaisaRoll. Up to 5 a month.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('invite-status-joined')).toHaveAccessibleName('Joined, 3');
    expect(screen.getByTestId('invite-status-not-eligible')).toHaveAccessibleName(
      'Not eligible, 1',
    );
    expect(screen.queryByTestId('invite-cap-reached')).toBeNull();
    expect(track).toHaveBeenCalledWith('referral_screen_viewed', { from: 'you' });
  });

  it('Share opens the system share sheet with the link', async () => {
    serve({ 'GET /referrals': () => json(200, REFERRALS) });
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    await renderRouter(APP, { initialUrl: '/invite' });
    await user().press(await screen.findByTestId('invite-share'));
    expect(share).toHaveBeenCalledWith({
      message:
        'I use PaisaRoll to see where my salary goes. Try it: https://paisaroll.com/r/AB12CD34',
    });
    await waitFor(() =>
      expect(track).toHaveBeenCalledWith('referral_link_shared', { channel: 'system' }),
    );
  });

  it('with no invites, shows the empty words; at the monthly cap, says when new ones count', async () => {
    serve({
      'GET /referrals': () =>
        json(200, {
          ...REFERRALS,
          rewardedThisMonth: 5,
          counts: { joined: 0, finishingSetup: 0, rewarded: 0, notEligible: 0 },
        }),
    });
    await renderRouter(APP, { initialUrl: '/invite' });
    expect(await screen.findByTestId('invite-empty')).toBeOnTheScreen();
    expect(screen.getByTestId('invite-cap-reached')).toBeOnTheScreen();
  });

  it('offline with no saved copy offers Try again', async () => {
    serve({ 'GET /referrals': () => 'network' });
    await renderRouter(APP, { initialUrl: '/invite' });
    expect(await screen.findByTestId('invite-retry')).toBeOnTheScreen();
    await act(async () => undefined);
  });
});
