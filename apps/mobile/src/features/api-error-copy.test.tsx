/**
 * What a screen says for every error code the contract declares for a route the app calls (the
 * tables in docs/engineering/api.md, which a contract test keeps true): copy-style §9.2's words, the
 * server's own (api.md rule 4) or the app's for that code, and never the code itself. A code added
 * to a route fails here until its words are checked.
 */
import { act, screen, userEvent } from '@testing-library/react-native';
import { getDocumentAsync } from 'expo-document-picker';
import { renderRouter } from 'expo-router/testing-library';

import { platformFetch } from '@/core/api/platform-fetch';

import { endEveryScreen, everyScreen, show, startEveryScreen } from './testing/every-screen';

// The app has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string, options: { recursive: true; encoding: 'utf8' }): string[];
};
declare const __dirname: string;
const { readFileSync, readdirSync } = require('node:fs');

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
}));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation((uri: string) => ({
    uri,
    bytes: async () => new Uint8Array([0x25, 0x50, 0x44, 0x46]),
    delete: jest.fn(),
  })),
}));

// ---------------------------------------------------------------- the contract

interface Declared {
  route: string;
  /** [status, code] */
  codes: [number, string][];
}
const doc = readFileSync(`${__dirname}/../../../../docs/engineering/api.md`, 'utf8');
const appSource = readdirSync(`${__dirname}/..`, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f) && !/test|testing|schema\.d/.test(f))
  .map((f) => readFileSync(`${__dirname}/../${f}`, 'utf8'))
  .join('\n');
const called = (route: string) => {
  const [method, path] = route.split(' ') as [string, string];
  return (
    new RegExp(`api\\s*\\.${method}\\(\\s*'${path.replace(/[{}]/g, '\\$&')}'`).test(appSource) ||
    route === 'POST /statements' // sent with fetch, as a form
  );
};
const ROUTES: Declared[] = doc
  .split('### App API routes')[1]!
  .split('### admin-api routes')[0]!
  .split('\n')
  .filter((l) => l.startsWith('| `'))
  .map((l) => {
    const cells = l.split('|').map((c) => c.trim());
    const statuses = cells[4]!.split(',').map((s) => Number(s.trim()));
    const own = cells[5]!.split(';').flatMap((part) => {
      const status = Number(/\d{3}/.exec(part)?.[0]);
      return [...part.matchAll(/`([a-z][a-z0-9_]+)`/g)]
        .map((m) => m[1]!)
        .filter((code) => code !== 'login' && code !== 'purpose')
        .map((code) => [status, code] as [number, string]);
    });
    // Codes every route shares (the table above it). 401 and `deletion_scheduled` end the session.
    if (statuses.includes(400)) own.push([400, 'invalid_request']);
    return { route: cells[1]!.replace(/`/g, ''), codes: [...own, [500, 'internal_error']] };
  });

// ------------------------------------------------------------------ the screens

const fetchMock = platformFetch as jest.Mock;
const realFetch = globalThis.fetch;
const RealFormData = globalThis.FormData;

beforeEach(startEveryScreen);
afterEach(async () => {
  globalThis.fetch = realFetch;
  globalThis.FormData = RealFormData;
  await endEveryScreen();
});

type Step = () => unknown;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const settle = () => act(async () => void jest.advanceTimersByTime(1_000));
const open = (name: string): Step => {
  return () => show(everyScreen.find(([n]) => n === name)![1]);
};
const press =
  (...ids: string[]): Step =>
  async () => {
    for (const id of ids) {
      const found = /^[a-z0-9_-]+$/.test(id)
        ? await screen.findAllByTestId(id)
        : await screen.findAllByRole('button', { name: id });
      await user().press(found[0]!);
      await settle();
    }
  };
const type =
  (id: string, text: string): Step =>
  async () => {
    await user().clear(await screen.findByTestId(id));
    await user().type(screen.getByTestId(id), text);
    await settle();
  };
/** From here on, `route` ("PATCH /goals/{id}") answers with this; the rest as before. */
function answers(route: string, response: () => Response) {
  const before = fetchMock.getMockImplementation()!;
  const [method, path] = route.split(' ') as [string, string];
  const match = new RegExp(`^${path.replace(/\{\w+\}/g, '[^/]+')}$`);
  fetchMock.mockImplementation(async (req: Request) =>
    req.method === method && match.test(new URL(req.url).pathname) ? response() : before(req),
  );
}
const codeSent = () =>
  answers('POST /auth/otp/send', () =>
    Response.json({ otpRequestId: 'o1', resendAfterSeconds: 0 }, { status: 202 }),
  );
const proves = (prefix: string): Step[] => [
  codeSent,
  type(`${prefix}-phone`, '9876543210'),
  press(`${prefix}-send-code`),
  type(`${prefix}-code`, '123456'),
];
const sentPhone: Step[] = [
  open('P-Phone'),
  codeSent,
  type('phone-input', '9876543210'),
  press('phone-submit'),
];

const STATEMENT = '0193a1b2-0000-7000-8000-0000000000bb';

interface Action {
  /** Up to the last tap, with everything answered. */
  before: Step[];
  /** The tap that sends the request. */
  tap: Step;
}
const at = (before: Step[], tap: Step): Action => ({ before, tap });

/** Where each change is made. One screen each: the others share its code path. */
const ACTIONS: Record<string, Action> = {
  'POST /auth/otp/send': at(
    [open('P-Phone'), type('phone-input', '9876543210')],
    press('phone-submit'),
  ),
  'POST /auth/otp/verify': at(sentPhone, type('otp-input', '123456')),
  'PATCH /me': at([open('P-ProfileEdit'), type('profile-email', 'a@b.in')], press('profile-save')),
  'POST /me/phone': at(
    [open('P-PhoneChange'), ...proves('phone-change')],
    press('phone-change-submit'),
  ),
  'PUT /consents/{type}': at([open('P-Privacy')], press('privacy-consent-analytics-switch')),
  'PUT /notification-prefs': at([open('P-Reminders')], press('reminders-bills-switch')),
  'POST /privacy/export': at(
    [open('P-Export'), press('export-request'), ...proves('export-otp')],
    press('export-otp-submit'),
  ),
  'POST /privacy/delete': at(
    [open('P-Delete'), ...proves('delete-otp'), press('delete-otp-submit')],
    press('delete-final-confirm'),
  ),
  'PUT /tracker/profile': at(
    [open('P-Setup, edit'), type('salary-edit-salary', '90000'), press('salary-edit-save')],
    press('salary-edit-confirm-confirm'),
  ),
  'PUT /profile/financial': at(
    [open('P-PlanInputs, a step'), type('quiz-homeBills-box', '9000'), press('plan-step-done')],
    press('plan-inputs-save'),
  ),
  'POST /checkins/{id}/complete': at([open('P-CheckIn')], async () => {
    while (screen.queryByTestId('check-in-next')) await press('check-in-next')();
    await press('check-in-done')();
  }),
  'POST /statements': at(
    [
      () =>
        (getDocumentAsync as jest.Mock).mockResolvedValue({
          canceled: false,
          assets: [
            { uri: 'file:///s.pdf', name: 's.pdf', size: 2_000_000, mimeType: 'application/pdf' },
          ],
        }),
      open('P-StmtUpload'),
      press('statement-choose', 'statement-consent'),
    ],
    press('statement-submit'),
  ),
  'PUT /tracker/balance': at(
    [open('P-Balance'), type('balance-amount', '9000')],
    press('balance-save'),
  ),
  'PUT /categories/map': at(
    [open('P-CategoryMap'), press('category-map-reset')],
    press('category-map-reset-sheet-confirm'),
  ),
  'POST /goals': at(
    [open('P-GoalEdit, new'), press('goal-tile-new_phone'), type('goal-target', '90000')],
    press('goal-save'),
  ),
  'PATCH /goals/{id}': at(
    [open('P-GoalEdit, edit'), type('goal-target', '90000')],
    press('goal-save'),
  ),
  'DELETE /goals/{id}': at([open('P-GoalDetail'), press('Delete')], press('delete-goal-confirm')),
  'POST /goals/{id}/deposits': at(
    [open('P-Deposit'), type('deposit-amount', '500')],
    press('deposit-save'),
  ),
  'POST /bills': at(
    [
      open('P-BillEdit, new'),
      type('bill-name', 'Gas'),
      type('bill-amount', '900'),
      press('bill-due-day-5'),
    ],
    press('bill-save'),
  ),
  'PATCH /bills/{id}': at(
    [open('P-BillEdit, edit'), type('bill-amount', '900')],
    press('bill-save'),
  ),
  'DELETE /bills/{id}': at(
    [open('P-BillEdit, edit'), press('Delete')],
    press('delete-bill-confirm'),
  ),
  'POST /bills/{id}/paid': at(
    [open('P-Bills'), press('bill-mark-paid', 'mark-paid-one-by-one-yes')],
    press('mark-paid-confirm'),
  ),
  'POST /bills/{id}/skip': at([open('P-Bills')], press('Skip this month')),
  'POST /statements/{id}/apply': at([open('P-StmtReview')], press('review-apply')),
  'DELETE /statements/{id}/data': at(
    [open('P-Privacy'), press(`privacy-statement-delete-${STATEMENT}`)],
    press('privacy-statement-delete-confirm'),
  ),
  'POST /streak/freezes': at([open('P-FreezeSheet')], press('rewards-freeze-confirm')),
  'POST /themes/{theme}/purchase': at(
    [open('P-Themes'), press('rewards-theme-buy-sunset')],
    press('rewards-theme-confirm'),
  ),
  'PUT /themes/selected': at([open('P-Themes')], press('rewards-theme-use-royal_night')),
};

/** Sent in the background: nothing on the screen waits for the answer. */
const SILENT: Record<string, string> = {
  'POST /metrics/funnel': 'a count of the quiz’s steps',
  'PUT /me/moments/{moment}': 'remembers what was shown',
  'PUT /devices/push-token': 'tried again on the next start',
  'POST /auth/logout': 'the phone signs out whatever the answer',
  'POST /entries': 'the sync, which keeps the entries and says "Waiting to sync"',
  'POST /parser/corrections': 'an optional thank-you to the dictionary',
};

const GENERIC = 'Something went wrong on our side. Try again in a moment.';
const SERVER = 'What happened, and what to do.';
const own = (words: string) => () => words;
/** Which words a screen shows for a code: the server's (api.md rule 4) unless it is here. */
const WORDS: Record<string, (code: string) => string | null> = {
  'POST /auth/otp/verify': (code) =>
    // The account is made on P-Consent, which asks for both.
    ['consents_required', 'age_confirmation_required'].includes(code)
      ? 'Before we save your plan'
      : null,
  'POST /me/phone': (code) =>
    ({
      phone_in_use: 'This number is already linked to an account. Contact support.',
      same_phone: 'That’s the number you use now. Enter a different one.',
    })[code] ?? null,
  'PUT /profile/financial': (code) =>
    ({
      version_conflict:
        'Your answers changed on another device. Close this page and open it again to see them.',
      under_18: 'PaisaRoll is for people 18 and over.',
    })[code] ?? "We couldn't save your answers. Please try again.",
  'PUT /tracker/profile': own("We couldn't save that. Please try again."),
  'PUT /tracker/balance': own(GENERIC),
  'PUT /categories/map': own(GENERIC),
  'DELETE /goals/{id}': own(GENERIC),
  'POST /streak/freezes': (code) =>
    ({
      insufficient_coins: 'You need 50 coins. You have 120.',
      max_freezes_held: 'You already have 2 freezes',
    })[code] ?? GENERIC,
  'POST /themes/{theme}/purchase': (code) =>
    code === 'theme_owned' ? 'You already have this theme.' : null,
  'POST /checkins/{id}/complete': (code) =>
    ({
      not_found: 'That week’s check-in has closed.',
      checkin_already_completed: 'Check-in done',
    })[code] ?? GENERIC,
};

/** Every word on the screen in front, and what a screen reader says for it. */
function words(): string[] {
  const out: string[] = [];
  const walk = (n: NonNullable<typeof screen.root>) => {
    if (n.type === 'RNSScreen' && n.props['aria-hidden'] === true) return;
    if (/^RNSTabsScreen/.test(String(n.type)) && n.props.pointerEvents === 'none') return;
    if (n.props.accessibilityLabel) out.push(String(n.props.accessibilityLabel));
    const text = n.children.filter((c) => typeof c === 'string').join('');
    if (text) out.push(text);
    n.children.forEach((c) => typeof c !== 'string' && walk(c));
  };
  if (screen.root) walk(screen.root);
  return out;
}
/** What each field on the screen holds. */
const fields = () =>
  screen.root
    ? screen.root
        .queryAll((n) => n.type === 'TextInput')
        .map((n) => [n.props.testID, n.props.value] as [string, string])
    : [];
/** `otp_invalid`, `http_502`: a code, never a word. */
const RAW = /\b[a-z0-9]+(?:_[a-z0-9]+)+\b/;
const noCode = () => expect(words().filter((w) => RAW.test(w))).toEqual([]);

const fails = (status: number, code: string, message = SERVER) =>
  Response.json({ error: { code, message } }, { status });
/** The upload is sent with the phone's own fetch, as a form (statements/data/upload). */
class NativeFormData {
  _parts: [string, unknown][] = [];
  append(name: string, value: unknown) {
    this._parts.push([name, value]);
  }
}
function answersWith(route: string, response: () => Response) {
  answers(route, response);
  if (route !== 'POST /statements') return;
  globalThis.FormData = NativeFormData as unknown as typeof FormData;
  globalThis.fetch = jest.fn(async () => response()) as unknown as typeof fetch;
}

const CALLED = ROUTES.filter((r) => called(r.route));

it('has every route the app calls', () => {
  expect(CALLED.length).toBeGreaterThan(50);
  const changes = CALLED.map((r) => r.route).filter((r) => !r.startsWith('GET'));
  expect([...Object.keys(ACTIONS), ...Object.keys(SILENT)].sort()).toEqual(changes.sort());
  const loads = CALLED.map((r) => r.route).filter((r) => r.startsWith('GET'));
  expect(Object.keys(LOADS).sort()).toEqual(loads.sort());
});

describe.each(CALLED.filter((r) => ACTIONS[r.route]))('$route', ({ route, codes }) => {
  const { before, tap } = ACTIONS[route]!;
  const tapped = async (response: () => Response) => {
    for (const step of before) await step();
    const respond = jest.fn(response);
    answersWith(route, respond);
    await tap();
    await settle();
    expect(respond).toHaveBeenCalled();
  };

  // screens.md, legend, Er: "input kept".
  it('keeps what was typed', async () => {
    for (const step of before) await step();
    // On P-OTP the sixth figure is what sends it.
    const typed = fields().map(([id, v]) => [id, id === 'otp-input' ? '123456' : v]);
    answersWith(route, () => fails(500, 'internal_error'));
    await tap();
    await settle();
    expect(fields()).toEqual(typed);
  });

  it.each(codes)('%s %s', async (status, code) => {
    await tapped(() => fails(status, code));
    noCode();
    expect(words()).toContainEqual(WORDS[route]?.(code) ?? SERVER);
  });

  // From in front of the api (a gateway's page), or a code newer than this app, with no words.
  it.each([
    ['no error body', () => new Response('<html></html>', { status: 502 })],
    ['a new code with no words', () => fails(400, 'brand_new_code', '')],
  ])('%s', async (_, response) => {
    await tapped(response);
    noCode();
    expect(words()).toContainEqual(
      expect.stringMatching(/^(Something went wrong on our side\.|We couldn't save )/),
    );
  });
});

/** A screen that reads each. */
const LOADS: Record<string, string> = {
  'GET /config': 'P-Home',
  'GET /me': 'P-You',
  'GET /consents': 'P-Privacy',
  'GET /notification-prefs': 'P-Reminders',
  'GET /privacy/export/{id}': 'P-Export',
  'GET /profile/financial': 'P-PlanInputs',
  'GET /assessment': 'P-Level',
  'GET /plan/current': 'P-Plan',
  'GET /tracker/profile': 'P-Setup, edit',
  'GET /tracker/summary': 'P-Spends',
  'GET /cycles': 'P-CyclePicker',
  'GET /categories/map': 'P-CategoryMap',
  'GET /entries': 'P-EntryList',
  'GET /cycles/{start}/entries': 'P-EntryList, a past month',
  'GET /goals': 'P-Goals',
  'GET /goals/{id}/deposits': 'P-GoalDetail',
  'GET /bills': 'P-Bills',
  'GET /statements': 'P-Privacy',
  'GET /insights/summary': 'P-Insights',
  'GET /insights/daymap': 'P-DayMap',
  'GET /insights/year': 'P-Bucket',
  'GET /insights/money-type': 'P-MoneyType',
  'GET /insights/report-card': 'P-Grade',
  'GET /insights/monthly-read': 'P-MonthlyRead',
  'GET /insights/monthly-reads': 'P-Bucket',
  'GET /streak': 'P-Rewards',
  'GET /coins': 'P-Rewards',
  'GET /coins/history': 'P-CoinHistory',
  'GET /coins/pending': 'P-CoinHistory',
  'GET /badges': 'P-Rewards',
  'GET /themes': 'P-Themes',
  'GET /referrals': 'P-Referral',
  'GET /checkins/current': 'P-CheckIn',
};

describe.each(CALLED.filter((r) => LOADS[r.route]))('$route', ({ route, codes }) => {
  it.each([...codes, [502, 'http_502'] as [number, string]])('%s %s', async (status, code) => {
    const s = everyScreen.find(([n]) => n === LOADS[route])![1];
    answers(route, () =>
      code === 'http_502' ? new Response('<html></html>', { status }) : fails(status, code),
    );
    await renderRouter('./src/app', { initialUrl: s.open as string });
    await settle();
    await settle();
    expect(words().length).toBeGreaterThan(0);
    noCode();
  });
});
