/**
 * Every state in the States column of docs/product/screens.md §1–10 shows what the docs say it shows
 * (day five, lane A). The keys below are the words of the column itself, so a state added or changed
 * in the doc fails here until it has its check, or is written down as a question for the owner.
 */
import { act, screen, userEvent } from '@testing-library/react-native';
import { getDocumentAsync } from 'expo-document-picker';
import * as Network from 'expo-network';
import { renderRouter } from 'expo-router/testing-library';

import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';

import { apiAssessmentFor } from './bridge/testing/api-assessment';
import { signOut, SUMMARY } from './home/testing/signed-in-home';
import { createMemoryOutbox, resetEntriesOutboxForTests } from './spends/testing/memory-outbox';
import { resetPreviewsForTests } from './statements/data/preview';
import { endEveryScreen, EVERY_SCREEN, show, startEveryScreen } from './testing/every-screen';

// The app has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): { readFileSync(path: string, encoding: 'utf8'): string };
declare const __dirname: string;
const { readFileSync } = require('node:fs');

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
const mockPermission = jest.fn();
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: () => mockPermission(),
}));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation((uri: string) => ({
    uri,
    bytes: async () => new Uint8Array([0x25, 0x50, 0x44, 0x46]),
    delete: jest.fn(),
  })),
}));

const fetchMock = platformFetch as jest.Mock;
const realFetch = globalThis.fetch;
const RealFormData = globalThis.FormData;

beforeEach(async () => {
  mockPermission.mockResolvedValue({ granted: true, canAskAgain: true });
  await startEveryScreen();
});
afterEach(async () => {
  globalThis.fetch = realFetch;
  globalThis.FormData = RealFormData;
  await endEveryScreen();
});

// ---------------------------------------------------------------- the network

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const refusal = (status: number, code: string, message = '') =>
  reply(status, { error: { code, message } });

/** From here on, `route` ("GET /goals") answers with this; the rest as before. */
function answers(route: string, response: () => Response | Promise<Response>) {
  const before = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (req: Request) =>
    `${req.method} ${new URL(req.url).pathname}` === route ? response() : before(req),
  );
}
const has = (route: string, body: unknown) => answers(route, () => reply(200, body));
const refuses = (route: string, status: number, code: string, message = '') =>
  answers(route, () => refusal(status, code, message));
/** The body `route` has now, changed. */
async function changes<T>(route: string, change: (body: T) => unknown) {
  const [method, path] = route.split(' ');
  const now = await fetchMock.getMockImplementation()!({ method, url: `http://api${path}` });
  const body = change((await (now as Response).json()) as T);
  has(route, body);
}
const NO_QUIZ = () => {
  for (const route of ['GET /assessment', 'GET /profile/financial'])
    refuses(route, 404, 'quiz_not_taken', 'Find your money level first.');
};
const quizLacks = async () => {
  has('GET /assessment', PROVISIONAL);
  await changes<object>('GET /plan/current', (p) => ({ ...p, provisional: true }));
};
const PROVISIONAL = apiAssessmentFor({ ...PARITY, emergencyFund: { kind: 'unknown' } });

const noConnection = () => fetchMock.mockRejectedValue(new TransportError('network')) as unknown;
/** The phone loses its connection, with the screen open. */
const goesOffline = async () => {
  noConnection();
  await act(async () =>
    (Network.addNetworkStateListener as jest.Mock).mock.calls.forEach(([told]) =>
      told({ isConnected: false, isInternetReachable: false }),
    ),
  );
  await settle();
};

// ------------------------------------------------------------------ the screen

const settle = () => act(async () => void jest.advanceTimersByTime(3_000));
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const find = (id: string, part?: string) => {
  const s = EVERY_SCREEN.find((e) => e.id === id && (part === undefined || e.part === part));
  if (!s) throw new Error(`${id}, ${part} isn't in the list`);
  return s;
};
const open = (id: string, part?: string) => show(find(id, part));
/** Opens it without waiting for its content, for a state that never gets there. */
async function openAnyway(id: string, part?: string) {
  const s = find(id, part);
  if (s.draft) await saveDraft({ answers: PARITY, step: 5, finished: true });
  if (s.signedOut) await signOut();
  await s.before?.();
  await renderRouter('./src/app', { initialUrl: s.open as string });
  await settle();
  await settle();
}
const press = async (...ids: string[]) => {
  for (const id of ids) await user().press(await screen.findByTestId(id));
  await act(async () => void jest.advanceTimersByTime(500)); // a toast is still up
};
const pressNamed = async (name: string) => {
  await user().press(screen.getAllByRole('button', { name })[0]!);
  await settle();
};
const type = async (id: string, text: string) => {
  await user().clear(await screen.findByTestId(id));
  if (text) await user().type(screen.getByTestId(id), text);
  await settle();
};
const says = async (text: string | RegExp) =>
  expect((await screen.findAllByText(text, {}, { timeout: 5_000 })).length).toBeGreaterThan(0);
const off = (...ids: string[]) =>
  ids.forEach((id) => screen.getAllByTestId(id).forEach((el) => expect(el).toBeDisabled()));
const offNamed = (...names: string[]) =>
  names.forEach((name) =>
    screen.getAllByRole('button', { name }).forEach((el) => expect(el).toBeDisabled()),
  );

const SAVED_COPY = /^You’re offline\. Showing what we had saved\./;
const ERROR = /^Something went wrong on our side\. Try again in a moment\.$/;

// ------------------------------------------------------------- the usual states

/** L: a skeleton, never a blank screen. */
const loads = (id: string, part?: string) => async () => {
  fetchMock.mockImplementation(() => new Promise(() => undefined));
  await openAnyway(id, part);
  expect(screen.getAllByTestId('loaded-skeleton').length).toBeGreaterThan(0);
};
/** Er on opening: the message, and Try again, which works. */
const failsToLoad =
  (id: string, part?: string, message: string | RegExp = ERROR) =>
  async () => {
    const works = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (req: Request) =>
      new URL(req.url).pathname === '/config' ? works(req) : refusal(500, 'internal'),
    );
    await openAnyway(id, part);
    await says(message);
    fetchMock.mockImplementation(works);
    await pressNamed('Try again');
    expect(await screen.findByTestId(find(id, part).ready)).toBeOnTheScreen();
  };
/** O for a read: the last copy, and a line that says so. */
const showsSaved =
  (id: string, part?: string, line = SAVED_COPY) =>
  async () => {
    await open(id, part);
    await screen.unmount();
    noConnection();
    await open(id, part); // waits for its content
    await goesOffline();
    await says(line);
  };
/** O for an action: "Needs internet" up front and the button off, as the phone goes offline. */
const isBlocked =
  (id: string, part: string | undefined, buttons: string[], ...before: Step[]) =>
  async () => {
    await open(id, part);
    for (const step of before) await step();
    await goesOffline();
    await says(/Needs internet/);
    off(...buttons);
  };
/** O for something that works with no connection. */
const works = (id: string, part?: string) => async () => {
  noConnection();
  await open(id, part);
  await goesOffline();
  expect(screen.getByTestId(find(id, part).ready)).toBeEnabled();
  expect(screen.queryByText(/^Needs internet/)).toBeNull();
};
const banner = (tab: string) => () =>
  expect(screen.getByTestId(`offline-banner-${tab}`)).toHaveTextContent(
    'You’re offline. Showing what was saved.',
  );

/** Checked by a test elsewhere, by its title. */
const checkedIn = (file: string, title: string) => async () =>
  expect(readFileSync(`${__dirname}/../${file}`, 'utf8')).toContain(title);

// ------------------------------------------------------------------- statements

class NativeFormData {
  _parts: [string, unknown][] = [];
  append(name: string, value: unknown) {
    this._parts.push([name, value]);
  }
}
/** Picks a PDF, ticks the box and sends it; the server answers with `response`. */
async function sendStatement(response: () => Response | Promise<Response>, size = 2_000_000) {
  (getDocumentAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///cache/s.pdf', name: 's.pdf', size, mimeType: 'application/pdf' }],
  });
  globalThis.FormData = NativeFormData as unknown as typeof FormData;
  globalThis.fetch = jest.fn(async () => response()) as unknown as typeof fetch;
  await open('P-StmtUpload');
  await press('statement-choose', 'statement-consent');
}
/** The server's own words for a refused statement are shown (api.md rule 4). */
const statementRefused = (status: number, code: string, message: string) => async () => {
  await sendStatement(() => refusal(status, code, message));
  await press('statement-submit');
  await says(message);
};

// ------------------------------------------------------------------------ the table

type Step = () => unknown;
/** A check, several named ones, or a question for the owner. */
type Case = Step | { [name: string]: Case } | { ask: string };

const LOAD_PLAN = /^We couldn't load your (plan|details|answers)\. Please try again\.$/;
const quizError = (step: number, box: string, message: RegExp) => async () => {
  await open(`P-Quiz${step}`);
  await type(box, '9999999999');
  await says(message);
};
const otpRefused = (code: string, message: string) => async () => {
  has('POST /auth/otp/send', { otpRequestId: 'o1', resendAfterSeconds: 30, expiresAt: '' });
  refuses('POST /auth/otp/verify', 400, code, message);
  await open('P-Phone');
  await type('phone-input', '9876543210');
  await press('phone-submit');
  await type('otp-input', '123456');
  await says(message);
};
const export_ = (body: object, message: string) => async () => {
  await open('P-Export');
  await sendExport(() => reply(200, { id: 'x1', readyBy: '2026-12-13T06:00:00Z', ...body }));
  await says(message);
};
async function sendExport(response: () => Response) {
  has('POST /auth/otp/send', { otpRequestId: 'o1', resendAfterSeconds: 30 });
  answers('POST /privacy/export', response);
  await press('export-request');
  await type('export-otp-phone', '9876543210');
  await press('export-otp-send-code');
  await type('export-otp-code', '123456');
  await press('export-otp-submit');
}
const phoneChange = (route: string, code: string, message: string) => async () => {
  has('POST /auth/otp/send', { otpRequestId: 'o1', resendAfterSeconds: 30 });
  refuses(route, 409, code);
  await open('P-PhoneChange');
  await type('phone-change-phone', '9876543210');
  await press('phone-change-send-code');
  if (route === 'POST /me/phone') {
    await type('phone-change-code', '123456');
    await press('phone-change-submit');
  }
  await says(message);
};

const STATES: Record<string, Record<string, Case>> = {
  'P-Splash': {
    L: { ask: 'the native splash can’t be seen in Jest: a device check (qa checklist §3)' },
    'Er (config fetch failed → use cached config; no cache → retry)': {
      'uses the cached config': checkedIn(
        'core/config/config.test.tsx',
        'keeps the last good config when the fetch fails',
      ),
      'no cache': {
        ask: 'the doc says retry; the app opens (system-gate.test.tsx "first launch offline")',
      },
    },
  },
  'P-SystemGate': {
    Er: checkedIn(
      'core/shell/system-gate.test.tsx',
      'Retry fetches the config again and lets the app back in when the pause ends',
    ),
  },
  'P-Welcome': {
    'Banner variants: logged out on another phone': checkedIn(
      'features/intro/welcome-banners.test.tsx',
      'after another phone signs in, says so',
    ),
    'account deleted': checkedIn(
      'features/intro/welcome-banners.test.tsx',
      'focuses the deleted banner',
    ),
    'session expired': checkedIn(
      'features/intro/welcome-banners.test.tsx',
      'after the session ends for any other server reason, says you have been logged out',
    ),
  },
  'P-Phone': {
    'Er (invalid number, rate limited)': {
      'invalid number': async () => {
        await open('P-Phone');
        await type('phone-input', '123');
        await press('phone-submit');
        await says('Enter a valid 10-digit mobile number');
      },
      'rate limited': async () => {
        refuses('POST /auth/otp/send', 429, 'rate_limited', 'Too many tries. Try later.');
        await open('P-Phone');
        await type('phone-input', '9876543210');
        await press('phone-submit');
        await says('Too many tries. Try later.');
      },
    },
    'O (blocked: needs internet)': isBlocked('P-Phone', undefined, ['phone-submit']),
  },
  'P-OTP': {
    'L (verifying)': {
      ask: 'nothing shows while a code is checked, and the docs give no words or component for it',
    },
    'Er (wrong, expired, locked)': {
      wrong: otpRefused('otp_invalid', 'That code didn’t match. Try again.'),
      expired: otpRefused('otp_expired', 'That code has expired. Ask for a new one.'),
      locked: otpRefused('otp_locked', 'Too many wrong tries. Try again later.'),
    },
    O: async () => {
      await open('P-OTP');
      await goesOffline();
      await says('Needs internet');
      offNamed('Resend code');
    },
  },
  'P-Consent': {
    Er: async () => {
      await changes<{ values: object }>('GET /config', (c) => ({
        ...c,
        values: {
          ...c.values,
          'consent.terms_privacy.version': '1.0',
          'consent.account_updates.version': '1.0',
        },
      }));
      await otpRefused('consents_required', 'Before we save your plan')();
      const boxes = screen.getAllByRole('checkbox').slice(0, 3);
      for (const box of boxes) await user().press(box);
      refuses('POST /auth/otp/verify', 503, 'service_unavailable', 'We can’t do that just now.');
      await press('consents-submit');
      await says('We can’t do that just now.');
      for (const box of boxes) expect(box).toBeChecked();
      expect(screen.getByTestId('consents-submit')).toBeEnabled();
    },
    O: isBlocked('P-Consent', undefined, ['consents-submit'], () =>
      press('consents-age', 'consents-terms', 'consents-updates'),
    ),
  },
  'P-Name': {
    'Er (validation)': async () => {
      await open('P-Name');
      await type('name-input', '1');
      await press('profile-submit');
      await says('Use 2 to 50 letters and spaces');
    },
    O: isBlocked('P-Name', undefined, ['profile-submit']),
  },
  'P-Quiz1': {
    'Er (validation)': quizError(1, 'quiz-salary-box', /^Enter an amount from/),
    'P (not sure chosen)': checkedIn(
      'features/quiz/QuizScreen.test.tsx',
      '"Not sure" counts as an answer and is stored as unknown, never ₹0',
    ),
  },
  'P-Quiz2': { Er: quizError(2, 'quiz-homeBills-box', /^Enter an amount up to/) },
  'P-Quiz3': { Er: { ask: 'every answer is a choice, so nothing can be entered wrong' } },
  'P-Quiz4': { Er: quizError(4, 'quiz-emergencyFund-box', /^Enter an amount up to/) },
  'P-Quiz5': { Er: quizError(5, 'quiz-monthlyInvestments-box', /^Enter an amount up to/) },
  'P-Reveal': {
    'L (staged checks ≤ 2 s)': async () => {
      await saveDraft({ answers: PARITY, step: 5, finished: true });
      await renderRouter('./src/app', { initialUrl: '/reveal?fresh=1' });
      expect(await screen.findByTestId('reveal-checklist')).toBeOnTheScreen();
      await act(async () => void jest.advanceTimersByTime(2_000));
      await settle();
      expect(await screen.findByTestId('reveal-identity')).toBeOnTheScreen();
    },
    P: async () => {
      await saveDraft({
        answers: { ...PARITY, emergencyFund: { kind: 'unknown' } },
        step: 5,
        finished: true,
      });
      await renderRouter('./src/app', { initialUrl: '/reveal' });
      expect(await screen.findByTestId('reveal-provisional')).toBeOnTheScreen();
      await says(/^Some answers are "Not sure", so this result is provisional\./);
    },
    'Er (engine failure → retry)': checkedIn(
      'features/reveal/engine-error.test.tsx',
      'shows the PRD engine-error copy with Try again, and keeps the answers',
    ),
  },
  'P-HowCalc': {
    P: {
      ask: 'PRD §4.5 has nothing that changes on a provisional result; DIS-5 is on P-Reveal under it',
    },
  },
  'P-Plan': {
    L: loads('P-Plan'),
    P: async () => {
      await quizLacks();
      await open('P-Plan');
      expect(screen.getByTestId('plan-provisional')).toBeOnTheScreen();
      await says(/this result is provisional/);
    },
    'E (no quiz → "Find your money level")': async () => {
      NO_QUIZ();
      await openAnyway('P-Plan');
      await says('Find your money level to see your plan');
    },
    'O (cached)': showsSaved('P-Plan'),
  },
  'P-PlanInputs': {
    L: loads('P-PlanInputs'),
    Er: failsToLoad('P-PlanInputs', undefined, LOAD_PLAN),
    'O (blocked: saving needs internet)': isBlocked('P-PlanInputs', undefined, [
      'plan-inputs-save',
    ]),
  },
  'P-Level': {
    L: loads('P-Level'),
    P: async () => {
      await quizLacks();
      await open('P-Level');
      expect(screen.getByTestId('level-provisional')).toBeOnTheScreen();
      await says(/this result is provisional/);
    },
    'E (no quiz state)': async () => {
      NO_QUIZ();
      await openAnyway('P-Level');
      await says('Find my money level');
    },
  },
  'P-Home': {
    'L (skeleton)': loads('P-Home'),
    'E (tracker not set up → setup card)': async () => {
      refuses('GET /tracker/summary', 404, 'tracker_not_set_up');
      await openAnyway('P-Home');
      expect(screen.getByTestId('home-not-set-up')).toBeOnTheScreen();
      await says('Track your salary and save for a goal');
    },
    O: async () => {
      await showsSaved('P-Home')(); // its level card included
      banner('home')();
      await says('Good morning, Priya');
    },
    'P (level card chip)': async () => {
      await quizLacks();
      await open('P-Home');
      expect(screen.getByTestId('home-provisional')).toBeOnTheScreen();
    },
    'outdated balance': async () => {
      has('GET /tracker/summary', { ...SUMMARY, outdated: 'stale' });
      await openAnyway('P-Home');
      expect(screen.getByTestId('card-outdated')).toBeOnTheScreen();
      await says('Update bank balance');
    },
    'negative balance': async () => {
      has('GET /tracker/summary', {
        ...SUMMARY,
        balancePaise: -10_000,
        leftUntilSalaryPaise: 0,
        perDayPaise: 0,
      });
      await openAnyway('P-Home');
      expect(screen.getByTestId('card-update')).toBeOnTheScreen();
      await says('Update your balance');
    },
    'no quiz (empty rings + "Find your money level")': async () => {
      NO_QUIZ();
      await openAnyway('P-Home');
      expect(screen.getByTestId('home-find-level')).toBeOnTheScreen();
      await says('Find your money level');
    },
  },
  'P-Setup': {
    Er: {
      'set up': failsToLoad('P-Setup', 'create', LOAD_PLAN),
      'salary edit': failsToLoad('P-Setup', 'edit', LOAD_PLAN),
    },
    'O (blocked)': {
      'set up': isBlocked('P-Setup', 'create', ['setup-save']),
      'salary edit': isBlocked('P-Setup', 'edit', ['salary-edit-save']),
    },
  },
  'P-FirstSpend': { 'O (works offline)': works('P-FirstSpend') },
  'P-AnalyticsCard': {
    'O (needs internet; retried next open)': async () => {
      const { markPromptDue, promptDue } =
        jest.requireActual<typeof import('./home/model/prompts')>('./home/model/prompts');
      const me = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
      markPromptDue(me, 'analyticsCard');
      has('GET /consents', { consents: [] });
      await changes<{ seen: string[] }>('GET /me/moments', ({ seen }) => ({
        seen: seen.filter((s) => s !== 'analytics_card'),
      }));
      await openAnyway('P-Home');
      await screen.findByTestId('home-analytics-allow');
      await goesOffline();
      await press('home-analytics-allow');
      await says("You're offline. We'll ask again next time you open the app.");
      expect(promptDue(me, 'analyticsCard')).toBe(true);
    },
  },
  'P-Spends': {
    L: loads('P-Spends'),
    'E (no spends yet)': async () => {
      resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
      await open('P-Spends');
      await says('No spends yet');
      expect(screen.getByRole('button', { name: 'Add a spend' })).toBeOnTheScreen();
    },
    O: async () => {
      await showsSaved('P-Spends')();
      banner('spends')();
    },
    outdated: async () => {
      has('GET /tracker/summary', { ...SUMMARY, outdated: 'salary_not_credited' });
      await open('P-Spends');
      expect(screen.getByTestId('card-outdated')).toBeOnTheScreen();
      await says('You haven’t logged spends for a while, so we didn’t add your salary.');
    },
    'day-1 variant': checkedIn(
      'features/spends/spends.test.tsx',
      'day 1 of the tracker: Salary · Next salary · Spent (PRD §6.2 money card variants)',
    ),
    'not set up (→ P-Setup)': async () => {
      refuses('GET /tracker/summary', 404, 'tracker_not_set_up');
      await openAnyway('P-Spends');
      expect(screen.getByTestId('card-not-set-up')).toBeOnTheScreen();
      expect(screen.getByTestId('card-set-up')).toHaveAccessibleName('Set up');
    },
  },
  'P-AddSheet': {
    'O (statement and balance rows disabled with "Needs internet"; spend, income, goal deposit and "No spend today" work offline, conflict-log 103)':
      async () => {
        resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() })); // no spend today
        await open('P-AddSheet');
        await goesOffline();
        off('add-statement', 'add-balance');
        await says('Needs internet');
        for (const id of ['add-spend', 'add-income', 'add-goal', 'add-noSpend'])
          expect(screen.getByTestId(id)).toBeEnabled();
      },
  },
  'P-Entry': {
    'Er (validation)': async () => {
      await open('P-Entry', 'spend');
      await press('entry-save');
      await says('Enter an amount');
    },
    'O (saves to outbox; the row reads "Saved on this phone, waiting to sync", conflict-log 108)':
      async () => {
        await open('P-Entry', 'spend');
        await goesOffline();
        await type('entry-amount', '250');
        await press('entry-save');
        await says('Saved. Waiting to sync');
      },
  },
  'P-VoiceText': {
    'L (listening, parsing)': {
      ask: 'listening isn’t built (the mic is hidden until Q15), and parsing is instant',
    },
    "Er (couldn't read, mic denied, recogniser unavailable)": {
      'couldn’t read': async () => {
        await open('P-VoiceText', 'empty');
        await type('voice-text', ',');
        await says('We couldn’t find an amount. Try ‘Lunch 250’.');
      },
      'the mic': { ask: 'not built: the mic is hidden until Q15' },
    },
    'O (works offline)': works('P-VoiceText', 'read'),
  },
  'P-Balance': {
    Er: async () => {
      await open('P-Balance');
      await type('balance-amount', '');
      await press('balance-save');
      await says('Enter an amount');
      refuses('PUT /tracker/balance', 500, 'internal');
      await type('balance-amount', '5000');
      await press('balance-save');
      await says(ERROR);
    },
    'O (blocked: balance updates need internet, offline-sync §1)': isBlocked(
      'P-Balance',
      undefined,
      ['balance-save'],
    ),
  },
  'P-EntryList': {
    L: loads('P-EntryList', 'a past month'),
    'E (no entries for the filter)': async () => {
      resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
      await open('P-EntryList');
      await says('No spends here this cycle.');
    },
    O: {
      'this cycle': works('P-EntryList'),
      'the cycle before (offline-sync §1)': async () => {
        await open('P-EntryList', 'a past month');
        await screen.unmount();
        noConnection();
        await open('P-EntryList', 'a past month');
        await says('Lunch');
      },
    },
  },
  'P-CyclePicker': {
    L: loads('P-CyclePicker'),
    'E (first cycle)': async () => {
      await changes<{ cycles: unknown[] }>('GET /cycles', ({ cycles }) => ({
        cycles: cycles.slice(1),
      }));
      await openAnyway('P-CyclePicker');
      await says('Your first cycle is still going.');
    },
  },
  'P-StmtUpload': {
    'L (reading, ≤ 30 s target)': async () => {
      await sendStatement(() => new Promise<Response>(() => undefined));
      await press('statement-submit');
      await says('Reading your statement. This can take up to 30 seconds.');
    },
    'Er (wrong password, too short, not PDF, too large, unreadable, rate limited)': {
      'wrong password': statementRefused(422, 'statement_password', 'Check the PDF password.'),
      'too short': statementRefused(422, 'statement_too_short', 'Upload 3 months or more.'),
      unreadable: async () => {
        await statementRefused(422, 'statement_unreadable', 'We couldn’t read this file.')();
      },
      'rate limited': statementRefused(429, 'rate_limited', 'Try again tomorrow.'),
      'not PDF': async () => {
        (getDocumentAsync as jest.Mock).mockResolvedValue({
          canceled: false,
          assets: [{ uri: 'file:///s.csv', name: 's.csv', size: 9, mimeType: 'text/csv' }],
        });
        await open('P-StmtUpload');
        await press('statement-choose');
        await says('Please upload your statement as a PDF.');
      },
      'too large': async () => {
        (getDocumentAsync as jest.Mock).mockResolvedValue({
          canceled: false,
          assets: [
            {
              uri: 'file:///s.pdf',
              name: 's.pdf',
              size: 11 * 1_048_576,
              mimeType: 'application/pdf',
            },
          ],
        });
        await open('P-StmtUpload');
        await press('statement-choose');
        await says('This file is too big. Upload a PDF under 10 MB.');
      },
    },
    'O (blocked)': isBlocked('P-StmtUpload', undefined, ['statement-submit']),
  },
  'P-StmtPattern': {
    L: { ask: 'the pattern arrives with the upload’s answer, so there is nothing to load' },
    Er: async () => {
      resetPreviewsForTests();
      await openAnyway('P-StmtPattern');
      await says('We no longer have what this statement showed. Upload it again to see it.');
    },
  },
  'P-StmtReview': {
    Er: {
      'its reads fail': failsToLoad('P-StmtReview'),
      'Apply fails': async () => {
        answers('POST /statements/0193a1b2-0000-7000-8000-0000000000aa/apply', () =>
          refusal(500, 'internal'),
        );
        await open('P-StmtReview');
        await press('review-apply');
        await says(ERROR);
      },
    },
    'O (blocked)': isBlocked('P-StmtReview', undefined, ['review-apply']),
  },
  'P-Bills': {
    L: loads('P-Bills'),
    'E (no bills)': async () => {
      has('GET /bills', { bills: [] });
      await openAnyway('P-Bills');
      await says('No bills yet');
    },
    'quiz EMIs line (quiz EMIs above ₹0 and no EMI bill; above the list or the empty state)':
      async () => {
        await changes<{ answers: { expenses: object } }>('GET /profile/financial', (p) => ({
          ...p,
          answers: {
            ...p.answers,
            expenses: { ...p.answers.expenses, emis: { status: 'known', value: 500_000 } },
          },
        }));
        await open('P-Bills');
        expect(await screen.findByTestId('bills-emi-prompt')).toHaveTextContent(
          'You told us you pay EMIs. Add them for reminders.',
        );
      },
    O: async () => {
      await showsSaved('P-Bills')();
      await says('Needs internet');
      off('bill-mark-paid');
      offNamed('Skip this month');
    },
  },
  'P-BillEdit': {
    Er: {
      'the bill did not load': failsToLoad('P-BillEdit', 'edit'),
      'the save failed': async () => {
        answers('PATCH /bills/0193a1b2-0000-7000-8000-0000000000b1', () =>
          refusal(500, 'internal'),
        );
        await open('P-BillEdit', 'edit');
        await type('bill-amount', '5000');
        await press('bill-save');
        await says(ERROR);
      },
    },
    'O (blocked: bills need internet, offline-sync §1)': {
      new: isBlocked('P-BillEdit', 'new', ['bill-save']),
      edit: async () => {
        await isBlocked('P-BillEdit', 'edit', ['bill-save'])();
        offNamed('Delete');
      },
    },
  },
  'P-Goals': {
    L: loads('P-Goals'),
    'E (no goals)': async () => {
      has('GET /goals', { goals: [] });
      await openAnyway('P-Goals');
      await says('Save for what matters');
    },
    O: async () => {
      await showsSaved('P-Goals')();
      banner('goals')();
      await says('Needs internet');
      off('new-goal');
    },
    'P (emergency-fund suggestion chip)': async () => {
      has('GET /goals', { goals: [] });
      await quizLacks();
      await openAnyway('P-Goals');
      expect(await screen.findByTestId('goals-ef-provisional')).toBeOnTheScreen();
    },
    'limit reached': async () => {
      await changes<{ goals: object[] }>('GET /goals', ({ goals }) => ({
        goals: Array.from({ length: 5 }, (_, i) => ({ ...goals[0], id: `${i}` })),
      }));
      await openAnyway('P-Goals');
      await says('You can have 5 goals at a time. Finish or delete one to add another.');
      off('new-goal');
    },
    'achieved group (Goal Achiever caption)': async () => {
      await open('P-Goals');
      await press('goals-achieved-toggle');
      await says('Goal Achiever');
    },
  },
  'P-GoalDetail': {
    L: loads('P-GoalDetail'),
    O: async () => {
      await showsSavedDetail();
      await says('Needs internet');
      off('goal-take-out');
      offNamed('Edit', 'Delete');
    },
    achieved: async () => {
      await changes<{ goals: { status: string }[] }>('GET /goals', ({ goals }) => ({
        goals: goals.map((g) => ({ ...g, status: 'achieved', achievedAt: '2026-12-01T04:30:00Z' })),
      }));
      await openAnyway('P-GoalDetail');
      await says('You did it');
      await says('Goal Achiever');
    },
  },
  'P-GoalEdit': {
    Er: {
      'the goal did not load': failsToLoad('P-GoalEdit', 'edit'),
      'the save failed': async () => {
        refuses('PATCH /goals/0193a1b2-0000-7000-8000-000000000001', 500, 'internal');
        await open('P-GoalEdit', 'edit');
        await type('goal-target', '90000');
        await press('goal-save');
        await says(ERROR);
      },
    },
    'O (blocked: goals need internet to create)': {
      new: isBlocked('P-GoalEdit', 'new', ['goal-save']),
      edit: isBlocked('P-GoalEdit', 'edit', ['goal-save']),
      suggested: isBlocked('P-GoalEdit', 'suggested', ['goal-suggested-start']),
    },
    'P (suggested emergency fund chip)': async () => {
      await quizLacks();
      await open('P-GoalEdit', 'suggested');
      expect(screen.getByTestId('goal-suggested-provisional')).toBeOnTheScreen();
    },
    'limit reached': async () => {
      const words = 'You can have 5 goals at a time. Finish or delete one to add another.';
      refuses('POST /goals', 409, 'goal_limit_reached', words);
      await open('P-GoalEdit', 'new');
      await press('goal-tile-new_phone');
      await type('goal-target', '90000');
      await press('goal-save');
      await says(words);
    },
  },
  'P-Deposit': {
    Er: {
      'the goal did not load': failsToLoad('P-Deposit'),
      'the save failed': async () => {
        refuses('POST /goals/0193a1b2-0000-7000-8000-000000000001/deposits', 500, 'internal');
        await open('P-Deposit');
        await type('deposit-amount', '500');
        await press('deposit-save');
        await says(ERROR);
      },
    },
    'O (a deposit waits to sync, conflict-log 103; taking money out is blocked: it needs internet, offline-sync §1)':
      {
        'a deposit waits': async () => {
          await open('P-Deposit');
          await goesOffline();
          await type('deposit-amount', '500');
          await press('deposit-save');
          await says('Saved. Waiting to sync');
        },
        'taking money out is blocked': async () => {
          await renderRouter('./src/app', {
            initialUrl: '/goals/0193a1b2-0000-7000-8000-000000000001/deposit?mode=withdrawal',
          });
          await screen.findByTestId('deposit-save');
          await goesOffline();
          await says('Needs internet');
          off('deposit-save');
        },
      },
  },
  'P-Insights': {
    L: loads('P-Insights'),
    'E (too little data)': async () => {
      await changes<object>('GET /insights/summary', (s) => ({
        ...s,
        tilesLocked: true,
        tiles: [],
        moneyType: { status: 'locked', spendsNeeded: 4, daysNeeded: 3 },
      }));
      await open('P-Insights');
      await says('Add a few more spends to unlock your insights');
      await says('Your money type unlocks after 10 spends');
    },
    'O (cached)': showsSaved('P-Insights'),
    'no-plan state (skip path)': async () => {
      await changes<{ buckets: object[] }>('GET /insights/summary', (s) => ({
        ...s,
        buckets: s.buckets.map((b) => ({ ...b, plannedPaise: null, health: 'unavailable' })),
        saved: { plannedPaise: null, depositedPaise: 0 },
      }));
      await open('P-Insights');
      await says('Find your money level to see your plan');
    },
    'building-baseline state': async () => {
      await changes<object>('GET /insights/summary', (s) => ({
        ...s,
        reportCard: { status: 'building_baseline', cyclesLeft: 2 },
      }));
      await open('P-Insights'); // no grade chip yet (PRD §8.2 row 4); P-Grade says why
      expect(screen.queryByText(/^Grade /)).toBeNull();
    },
  },
  'P-Bucket': {
    L: loads('P-Bucket'),
    E: async () => {
      resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
      await open('P-Bucket');
      await says('No spends in this bucket yet.');
    },
    O: async () => {
      await open('P-Bucket');
      await screen.unmount();
      noConnection();
      await open('P-Bucket'); // its months, kept
      await says('What’s inside');
    },
  },
  'P-CategoryMap': {
    'O (blocked: mapping is a profile setting, online-only)': isBlocked(
      'P-CategoryMap',
      undefined,
      ['category-map-save', 'category-map-reset'],
      () => press('category-map-food', 'category-map-picker-food-family'),
    ),
  },
  'P-DayMap': {
    L: loads('P-DayMap'),
    E: async () => {
      await changes<{ days: object[] }>('GET /insights/daymap', (m) => ({
        ...m,
        days: m.days.map((d) => ({ ...d, band: 'nothing_logged', spentPaise: 0 })),
        biggestDay: null,
        weekdayAverages: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, averagePaise: 0 })),
      }));
      await openAnyway('P-DayMap');
      await says('Your days will fill in as you log spends.');
    },
    O: showsSaved('P-DayMap'),
  },
  'P-MoneyType': {
    L: loads('P-MoneyType'),
    'locked (not enough data)': async () => {
      has('GET /insights/money-type', {
        current: { status: 'locked', spendsNeeded: 4, daysNeeded: 3 },
        history: [],
      });
      await openAnyway('P-MoneyType');
      await says('Your money type unlocks after 10 spends');
    },
    '"so far this month"': async () => {
      await open('P-MoneyType');
      await says('So far this month');
    },
  },
  'P-Grade': {
    L: loads('P-Grade'),
    'building baseline (before the 4th salary day, conflict-log 32)': async () => {
      has('GET /insights/report-card', { status: 'building_baseline', cyclesLeft: 2 });
      await openAnyway('P-Grade');
      await says('Building your baseline');
      await says('Your first report card comes after 2 more salary days.');
    },
  },
  'P-MonthlyRead': {
    L: loads('P-MonthlyRead'),
    'short read (too little data)': checkedIn(
      'features/insights/monthly-read.test.tsx',
      'a short closed read asks for a few more spends, without blame',
    ),
    'O (cached once loaded)': showsSaved('P-MonthlyRead'),
  },
  'P-CheckIn': {
    L: loads('P-CheckIn'),
    'O (cached once generated)': showsSaved('P-CheckIn'),
  },
  'P-Rewards': {
    L: loads('P-Rewards'),
    'O (cached; buying disabled)': async () => {
      await showsSaved('P-Rewards')();
      await says('Needs internet');
      off('rewards-get-freeze', 'rewards-use-freeze');
    },
    'pending values': async () => {
      await open('P-Rewards');
      expect(screen.getByTestId('rewards-pending')).toHaveTextContent(/^\+\d+ pending$/);
    },
  },
  'P-CoinHistory': {
    L: loads('P-CoinHistory'),
    E: async () => {
      has('GET /coins/history', { entries: [], nextCursor: null });
      has('GET /coins/pending', { items: [] });
      await openAnyway('P-CoinHistory');
      await says('No coins yet');
    },
    O: showsSaved('P-CoinHistory'),
  },
  'P-Themes': {
    L: loads('P-Themes'),
    'O (buying disabled)': async () => {
      await showsSaved('P-Themes')();
      await says('Needs internet');
      off('rewards-theme-buy-sunset', 'rewards-theme-use-royal_night');
    },
  },
  'P-FreezeSheet': {
    'Er (insufficient coins, max held)': {
      'insufficient coins': async () => {
        await changes<object>('GET /coins', (c) => ({ ...c, balance: 20 }));
        await openAnyway('P-FreezeSheet');
        await says('You need 50 coins. You have 20.');
        off('rewards-freeze-confirm');
      },
      'max held': async () => {
        await changes<object>('GET /streak', (s) => ({ ...s, freezesHeld: 2 }));
        await openAnyway('P-FreezeSheet');
        await says('You already have 2 freezes');
        off('rewards-freeze-confirm');
      },
    },
    'O (disabled)': isBlocked('P-FreezeSheet', undefined, ['rewards-freeze-confirm']),
  },
  'P-BadgeSheet': {
    'earned / locked': {
      locked: async () => {
        await open('P-BadgeSheet');
        await says('Locked');
      },
      earned: async () => {
        await renderRouter('./src/app', { initialUrl: '/rewards/badge/streak_7' });
        await settle();
        await says('Earned 12 Nov');
      },
    },
  },
  'P-Referral': {
    L: loads('P-Referral'),
    'E (no invites yet)': async () => {
      await changes<object>('GET /referrals', (r) => ({
        ...r,
        rewardedThisMonth: 0,
        counts: { joined: 0, finishingSetup: 0, rewarded: 0, notEligible: 0 },
      }));
      await openAnyway('P-Referral');
      await says(
        'No invites yet. Share your code with a friend whose salary disappears by the 20th.',
      );
    },
    'O (sharing works; status cached)': async () => {
      await showsSaved('P-Referral')();
      expect(screen.getByRole('button', { name: 'Share' })).toBeEnabled();
    },
  },
  'P-You': {
    L: loads('P-You'),
    O: async () => {
      await open('P-You');
      await screen.unmount();
      noConnection();
      await open('P-You');
      await goesOffline();
      banner('you')();
      await says('Priya Sharma');
    },
  },
  'P-ProfileEdit': {
    Er: {
      'the profile did not load': failsToLoad('P-ProfileEdit'),
      'a bad email': async () => {
        await open('P-ProfileEdit');
        await type('profile-email', 'x');
        await press('profile-save');
        await says('Check the email address. It should look like name@example.com.');
      },
    },
    'O (blocked)': isBlocked('P-ProfileEdit', undefined, ['profile-save']),
  },
  'P-PhoneChange': {
    'Er (number in use, OTP errors)': {
      'number in use': phoneChange(
        'POST /me/phone',
        'phone_in_use',
        'This number is already linked to an account. Contact support.',
      ),
      'the same number': phoneChange(
        'POST /auth/otp/send',
        'same_phone',
        'That’s the number you use now. Enter a different one.',
      ),
    },
    'O (blocked)': isBlocked('P-PhoneChange', undefined, ['phone-change-send-code'], () =>
      type('phone-change-phone', '9876543210'),
    ),
  },
  'P-Reminders': {
    'O (blocked: reminder consent changes are online-only, consents.md §8)': isBlocked(
      'P-Reminders',
      undefined,
      ['reminders-master-switch', 'reminders-bills-switch'],
    ),
    'OS permission off banner': async () => {
      mockPermission.mockResolvedValue({ granted: false, canAskAgain: false });
      await open('P-Reminders');
      await says(
        'Notifications are off for PaisaRoll in your phone settings, so reminders can’t reach you.',
      );
      expect(screen.getByRole('button', { name: 'Open settings' })).toBeOnTheScreen();
    },
  },
  'P-Privacy': {
    L: loads('P-Privacy'),
    'O (consent changes blocked: online-only, consents.md §8)': isBlocked('P-Privacy', undefined, [
      'privacy-consent-analytics-switch',
      'privacy-consent-marketing-switch',
    ]),
  },
  'P-Export': {
    L: async () => {
      await export_({ status: 'queued' }, 'We’ll have it ready within 72 hours.')();
      await screen.unmount();
      answers('GET /privacy/export/x1', () => new Promise<Response>(() => undefined));
      await openAnyway('P-Export');
      expect(screen.getAllByTestId('loaded-skeleton').length).toBeGreaterThan(0);
    },
    Er: async () => {
      await open('P-Export');
      await sendExport(() => refusal(500, 'internal'));
      await says(ERROR);
    },
    'O (blocked)': isBlocked('P-Export', undefined, ['export-request']),
    'requested / ready / expired': {
      requested: export_({ status: 'queued' }, 'We’ll have it ready within 72 hours.'),
      ready: export_(
        {
          status: 'ready',
          downloadUrl: 'https://paisaroll.com/x',
          downloadExpiresAt: '2026-12-20T06:00:00Z',
        },
        'Your data is ready.',
      ),
      expired: export_(
        { status: 'expired' },
        'That download has expired. You can ask for a new one.',
      ),
    },
  },
  'P-Delete': {
    Er: async () => {
      refuses('POST /auth/otp/send', 409, 'phone_mismatch');
      await open('P-Delete');
      await type('delete-otp-phone', '9876543210');
      await press('delete-otp-send-code');
      await says('That isn’t the number on your account.');
    },
    'O (blocked)': isBlocked('P-Delete', undefined, ['delete-otp-send-code'], () =>
      type('delete-otp-phone', '9876543210'),
    ),
    'unsynced-entries warning': async () => {
      await open('P-Delete');
      expect(screen.getByTestId('delete-unsynced-warning')).toHaveTextContent(
        '3 changes on this phone haven’t synced yet. They won’t be saved if you delete now.',
      );
    },
  },
  'P-Help': {
    'L (FAQ list)': { ask: 'the questions are part of the app, so nothing loads' },
    'O (FAQ cached; contact links still work)': async () => {
      await works('P-Help')();
      expect(screen.getByTestId('help-whatsapp')).toBeEnabled();
      expect(screen.getByLabelText(/^Is PaisaRoll a bank\?/)).toBeOnTheScreen();
    },
  },
  'P-FAQ': {
    L: { ask: 'the questions are part of the app, so nothing loads' },
    Er: async () => {
      await renderRouter('./src/app', { initialUrl: '/you/help/no-such-question' });
      await settle();
      await says('We couldn’t find that question.');
    },
    'O (cached)': works('P-FAQ'),
  },
  'P-Legal': {
    'O (pages need internet)': async () => {
      await works('P-Legal')();
      expect(screen.getAllByLabelText(/Opens in the browser\. Needs internet\./)).toHaveLength(4);
    },
  },
  'P-Licences': { O: works('P-Licences') },
};

/** P-GoalDetail's saved copy: the goal itself, with its actions off. */
async function showsSavedDetail() {
  await open('P-GoalDetail');
  await goesOffline();
  await says('New phone');
}

/** Rows of the doc that aren't built, so none of their states can show. */
const NOT_BUILT = ['P-RootWarning', 'P-Plus', 'P-PlusActive'];

// ---------------------------------------------------------------------- the doc

/** "L, Er (a, b), O" → its states, leaving commas in brackets alone. */
function split(cell: string): string[] {
  let depth = 0;
  const out = [''];
  for (const c of cell) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === ',' && depth === 0) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((s) => s.trim()).filter((s) => !s.startsWith('—'));
}
function documented(): Record<string, string[]> {
  const doc = readFileSync(`${__dirname}/../../../../docs/product/screens.md`, 'utf8');
  const rows: Record<string, string[]> = {};
  for (const section of doc.split(/^## /m)) {
    const lines = section.split('\n').filter((l) => l.startsWith('|'));
    const cells = (line: string) => line.split(/(?<!\\)\|/).map((c) => c.trim());
    const at = lines[0] ? cells(lines[0]).indexOf('States') : -1;
    if (at < 0) continue;
    for (const line of lines.slice(2)) {
      const row = cells(line);
      if (row[1]!.startsWith('P-')) rows[row[1]!] = split(row[at]!);
    }
  }
  return rows;
}

it('every state in screens.md has its check here, or its question', () => {
  const doc = documented();
  expect(Object.keys(doc).length).toBeGreaterThan(70);
  const wanted = Object.entries(doc)
    .filter(([id, states]) => states.length > 0 && !NOT_BUILT.includes(id))
    .flatMap(([id, states]) => states.map((s) => `${id}: ${s}`));
  const here = Object.entries(STATES).flatMap(([id, s]) =>
    Object.keys(s).map((k) => `${id}: ${k}`),
  );
  expect(here.sort()).toEqual(wanted.sort());
});

function check(name: string, value: Case) {
  if (typeof value === 'function') it(name, async () => void (await value()));
  else if ('ask' in value) it.todo(`${name}: a question for the owner: ${String(value.ask)}`);
  else describe(name, () => Object.entries(value).forEach(([n, c]) => check(n, c)));
}
describe.each(Object.keys(STATES))('%s', (id) => {
  Object.entries(STATES[id]!).forEach(([name, value]) => check(name, value));
});
