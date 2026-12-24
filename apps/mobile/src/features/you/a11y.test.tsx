/** The accessibility pass (gate G3) for P-You and the screens under it. */
import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { auditA11y, canScrollTo, turnOnItsSide } from '@/core/testing/a11y-audit';
import { NARROW, squeeze, whatDoesntFit } from '@/core/testing/narrow';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';
import { resetToastForTests } from '@/features/spends/ui/Toast';

import { rememberExport } from './data/account';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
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

const STATEMENT = {
  id: '0193a1b2-0000-7000-8000-0000000000bb',
  bank: 'HDFC',
  uploadedAt: '2026-12-10T12:00:00+05:30',
  period: { from: '2026-09-01', to: '2026-11-30' },
  status: 'applied',
};

const EXPORT = {
  id: '0193a1b2-0000-7000-8000-0000000000cc',
  status: 'queued',
  requestedAt: '2026-12-20T12:00:00+05:30',
  readyBy: '2026-12-23T12:00:00+05:30',
  downloadUrl: null,
  downloadExpiresAt: null,
};

const REFERRALS = {
  code: 'AB12CD34',
  link: 'https://paisaroll.com/r/AB12CD34',
  rewardCoins: 100,
  rewardedThisMonth: 1,
  counts: { joined: 3, finishingSetup: 1, rewarded: 1, notEligible: 1 },
};

type Reply = { status: number; body?: unknown };
const ok = (body: unknown): Reply => ({ status: 200, body });
const FAILED: Reply = {
  status: 500,
  body: { error: { code: 'internal', message: '', requestId: 'r' } },
};
const ERROR = 'Something went wrong on our side. Try again in a moment.';
const ROUTES: Record<string, Reply> = {
  'GET /config': ok(CONFIG),
  'GET /me': ok(ME),
  'GET /consents': ok({ consents: CONSENTS }),
  'GET /notification-prefs': ok(PREFS),
  'GET /statements': ok({ statements: [STATEMENT, { ...STATEMENT, id: 's2', bank: 'SBI' }] }),
  'GET /referrals': ok(REFERRALS),
  'POST /auth/otp/send': {
    status: 202,
    body: { otpRequestId: OTP_ID, channel: 'sms', expiresInSeconds: 300, resendAfterSeconds: 30 },
  },
};
function serve(over: Record<string, Reply> = {}) {
  const routes = { ...ROUTES, ...over };
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const reply = routes[`${req.method} ${new URL(req.url).pathname}`];
    return reply
      ? new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
          status: reply.status,
          headers: { 'content-type': 'application/json' },
        })
      : new Response(null, { status: 404 });
  });
}

const os = Platform.OS;
let said: jest.SpyInstance;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const open = (initialUrl: string) => renderRouter(APP, { initialUrl });
/** What VoiceOver was told. */
const heard = () => said.mock.calls.map(([words]) => String(words));
const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  Platform.OS = 'ios';
  said = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockClear()
    .mockImplementation(() => undefined);
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  resetToastForTests();
  serve();
  createMMKV({ id: 'paisaroll.config' }).set('appConfig.v1', JSON.stringify(CONFIG));
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 30 * 86_400_000,
    refreshToken: 'r',
    userId: USER,
  });
});
afterEach(async () => {
  Platform.OS = os;
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

/** Left short because an existing test expects it (docs/qa/accessibility-audit.md, owner questions). */
const KNOWN = [
  /^month: Salary cycle 1–31 Dec\. Change cycle$/,
  /^month: .+, Needed for your account · Version 1\.0 · 5 Dec 2026$/,
];
const findings = () => auditA11y().filter((f) => !KNOWN.some((p) => p.test(f)));

/** Asks for a code, as the user would. */
async function askForCode(prefix: string) {
  await user().type(await screen.findByTestId(`${prefix}-phone`), '9876543210');
  await user().press(screen.getByTestId(`${prefix}-send-code`));
  await screen.findByTestId(`${prefix}-code`);
}

describe('every control named and big enough, dates in full, nothing cut', () => {
  it.each([
    ['/you', 'you-profile-card'],
    ['/you/profile', 'profile-save'],
    ['/you/phone', 'phone-change-send-code'],
    ['/you/reminders', 'reminders-daily-time'],
    ['/you/privacy', `privacy-statement-${STATEMENT.id}`],
    ['/you/privacy/export', 'export-request'],
    ['/you/privacy/delete', 'delete-otp-send-code'],
    ['/you/help', 'help-call'],
    ['/you/help/delete-account', 'faq-answer'],
    ['/you/legal', 'legal-version'],
    ['/you/licences', 'licence-react'],
    ['/invite', 'invite-status'],
  ])('%s', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    await act(async () => void jest.advanceTimersByTime(500));
    expect(findings()).toEqual([]);
  });

  it('the reminder times and an export that is on its way', async () => {
    await open('/you/reminders');
    await user().press(await screen.findByTestId('reminders-daily-time'));
    await screen.findByTestId('reminders-time-2100');
    expect(findings()).toEqual([]);
    await act(async () => screen.unmount());
    rememberExport(USER, EXPORT.id);
    serve({ [`GET /privacy/export/${EXPORT.id}`]: ok(EXPORT) });
    await open('/you/privacy/export');
    await screen.findByTestId('export-status');
    expect(findings()).toEqual([]);
  });
});

describe('names say what each control is for (2.4.6)', () => {
  it('each delete button names its statement', async () => {
    await open('/you/privacy');
    expect(await screen.findByTestId('privacy-statement-delete-s2')).toHaveAccessibleName(
      'Delete data from this statement: SBI, shared 10 December 2026',
    );
  });

  it('the wait for a new code is in seconds', async () => {
    await open('/you/phone');
    await askForCode('phone-change');
    expect(screen.getByTestId('phone-change-resend')).toHaveAccessibleName(
      /^Send a new code in \d+ seconds$/,
    );
  });
});

describe('what changes is said (4.1.3)', () => {
  it.each([
    ['/you', 'GET /me'],
    ['/you/profile', 'GET /me'],
    ['/you/reminders', 'GET /notification-prefs'],
    ['/you/privacy', 'GET /consents'],
    ['/invite', 'GET /referrals'],
  ])('%s says that it did not load', async (path, route) => {
    serve({ [route]: FAILED });
    await open(path);
    await waitFor(() => expect(heard()).toContain(ERROR));
  });

  it('a reminder that was not saved, with an icon beside the words', async () => {
    serve({ 'PUT /notification-prefs': FAILED });
    await open('/you/reminders');
    await user().press(await screen.findByTestId('reminders-coins-invites-switch'));
    await waitFor(() => expect(heard()).toContain(ERROR));
    expect(
      screen.getByTestId('reminders-error-icon', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
  });

  it('that a code was sent', async () => {
    await open('/you/phone');
    await askForCode('phone-change');
    await waitFor(() =>
      expect(heard()).toContain('Enter the 6-digit code sent to +91 98765 43210'),
    );
  });

  it('that no article matches', async () => {
    await open('/you/help');
    await user().type(await screen.findByTestId('help-faq-search'), 'zzzz');
    await act(async () => void jest.advanceTimersByTime(2_000));
    expect(heard().filter((s) => s.includes('zzzz'))).toHaveLength(1);
  });

  it('that an export is on its way', async () => {
    rememberExport(USER, EXPORT.id);
    serve({ [`GET /privacy/export/${EXPORT.id}`]: ok(EXPORT) });
    await open('/you/privacy/export');
    await waitFor(() => expect(heard()).toContain('We’ll have it ready within 72 hours.'));
  });
});

describe('colour is not the only signal (1.4.1)', () => {
  it('the chosen reminder time has a check', async () => {
    await open('/you/reminders');
    await user().press(await screen.findByTestId('reminders-daily-time'));
    expect(
      await screen.findByTestId('reminders-time-2100-check', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    expect(
      screen.queryByTestId('reminders-time-2045-check', { includeHiddenElements: true }),
    ).toBeNull();
  });
});

describe('text at 200% (§7): what sits side by side goes underneath', () => {
  it.each([
    ['/you', 'you-row-appearance'],
    ['/you', 'you-profile-card'],
    ['/invite', 'invite-status-joined'],
  ])('%s: %s', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    expect(flat(id).flexWrap).toBe('wrap');
  });

  it('a package’s name isn’t squeezed by its licence', async () => {
    await open('/you/licences');
    const name = within(await screen.findByTestId('licence-react')).getByText('react');
    expect(StyleSheet.flatten(name.props.style).flexBasis).toBe('60%');
  });
});

describe('on its side, at 200% text (1.3.4)', () => {
  let turnBack: () => void;
  beforeEach(() => {
    turnBack = turnOnItsSide();
  });
  afterEach(() => turnBack());

  it.each([
    ['/you', 'you-footer'],
    ['/you/profile', 'profile-save'],
    ['/you/phone', 'phone-change-send-code'],
    ['/you/reminders', 'reminders-coins-invites-switch'],
    ['/you/privacy', 'privacy-disclaimer'],
    ['/you/privacy/export', 'export-request'],
    ['/you/privacy/delete', 'delete-otp-send-code'],
    ['/you/help', 'help-faq-delete-account'],
    ['/you/legal', 'legal-version'],
    ['/you/licences', 'licence-react'],
    ['/invite', 'invite-status'],
  ])('%s scrolls to its last control', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    expect(canScrollTo(id)).toBe(true);
    expect(findings()).toEqual([]);
  });
});

describe.each(NARROW)('on %s, nothing runs off the screen (1.4.10)', (_, size) => {
  let putBack: () => void;
  beforeEach(() => {
    putBack = squeeze(size);
  });
  afterEach(() => putBack());

  it.each([
    ['/you', 'you-profile-card'],
    ['/you/profile', 'profile-save'],
    ['/you/phone', 'phone-change-send-code'],
    ['/you/reminders', 'reminders-daily-time'],
    ['/you/privacy', `privacy-statement-${STATEMENT.id}`],
    ['/you/privacy/export', 'export-request'],
    ['/you/privacy/delete', 'delete-otp-send-code'],
    ['/you/help', 'help-call'],
    ['/you/help/delete-account', 'faq-answer'],
    ['/you/legal', 'legal-version'],
    ['/you/licences', 'licence-react'],
    ['/invite', 'invite-status'],
  ])('%s', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    expect(whatDoesntFit()).toEqual([]);
  });
});

it('P-You: a profile that did not load can be tried again (conflict-log 107, M20)', async () => {
  serve({ 'GET /me': FAILED });
  await open('/you');
  const again = await screen.findByRole('button', { name: 'Try again' });
  serve();
  await user().press(again);
  expect(await screen.findByTestId('you-profile-card')).toBeOnTheScreen();
  expect(again).not.toBeOnTheScreen();
});
