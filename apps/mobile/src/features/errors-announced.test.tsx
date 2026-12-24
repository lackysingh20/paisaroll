/**
 * Every message that says what is wrong is read out when it appears, without moving focus
 * (docs/design/accessibility.md §3.3; WCAG 4.1.3): a polite live region for TalkBack, an announcement
 * for VoiceOver. One test per message.
 */
import { act, screen, userEvent } from '@testing-library/react-native';
import * as Network from 'expo-network';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { platformFetch } from '@/core/api/platform-fetch';

import { createMemoryOutbox, resetEntriesOutboxForTests } from './spends/testing/memory-outbox';
import { endEveryScreen, EVERY_SCREEN, show, startEveryScreen } from './testing/every-screen';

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

let announce: jest.SpyInstance;
beforeEach(async () => {
  announce = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockImplementation(() => undefined);
  await startEveryScreen();
});
afterEach(async () => {
  announce.mockRestore();
  await endEveryScreen();
});

const fetchMock = platformFetch as jest.Mock;

const none = undefined;
const replies = (status: number, code: string, message: string) =>
  new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const quizNotTaken = async () => {
  const reply = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (req: Request) =>
    req.url.includes('/profile/financial')
      ? replies(404, 'quiz_not_taken', 'Find your money level first.')
      : reply(req),
  );
};
/** From here on the server refuses every write. */
const writesFail = async () => {
  const reply = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (req: Request) =>
    req.method === 'GET'
      ? reply(req)
      : replies(500, 'internal', 'Something went wrong on our side.'),
  );
};
/** The phone loses its connection. */
const offline = async () => {
  fetchMock.mockRejectedValue(new TypeError('Network request failed'));
  await act(async () =>
    (Network.addNetworkStateListener as jest.Mock).mock.calls.forEach(([told]) =>
      told({ isConnected: false, isInternetReachable: false }),
    ),
  );
};

type User = ReturnType<typeof userEvent.setup>;
const press =
  (...ids: string[]) =>
  async (user: User) => {
    for (const id of ids) await user.press(screen.getByTestId(id));
  };
const pressText = (text: string) => (user: User) => user.press(screen.getByText(text));
const pressFirst = (label: string) => (user: User) =>
  user.press(screen.getAllByRole('button', { name: label })[0]!);
const type = (id: string, text: string) => async (user: User) => {
  await user.clear(screen.getByTestId(id));
  if (text) await user.type(screen.getByTestId(id), text);
};

const find = (id: string, part?: string) => {
  const s = EVERY_SCREEN.find((e) => e.id === id && e.part === part);
  if (!s) throw new Error(`${id}, ${part} isn't in the list`);
  return s;
};

/** Opens the screen, does the steps, and checks that `message` was read out once it showed. */
async function reads(
  message: RegExp,
  on: string,
  part?: string,
  ...steps: ((user: User) => Promise<unknown>)[]
) {
  await show(find(on, part));
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  for (const step of steps) await step(user);
  await isRead(message);
}

async function isRead(message: RegExp) {
  await act(async () => void jest.advanceTimersByTime(3_000));
  const texts = screen.getAllByText(message);
  expect(texts).toHaveLength(1);
  let region = texts[0]!.parent;
  let live = texts[0]!.props.accessibilityLiveRegion;
  while (region && live === undefined) {
    live = region.props.accessibilityLiveRegion;
    region = region.parent;
  }
  expect({ live, announced: announce.mock.calls.map(([said]) => said) }).toEqual({
    live: 'polite',
    announced: expect.arrayContaining([expect.stringMatching(message)]),
  });
}

describe('a field', () => {
  it('P-Phone: the number', () =>
    reads(
      /^Enter a valid 10-digit/,
      'P-Phone',
      none,
      type('phone-input', '123'),
      press('phone-submit'),
    ));
  it('P-OTP: the code', () =>
    reads(/^Something went wrong/, 'P-OTP', none, writesFail, type('otp-input', '123456')));
  it('P-Consent: the invite code', () =>
    reads(
      /^That code didn't work/,
      'P-Consent',
      none,
      pressText('Have an invite code?'),
      type('invite-input', 'X'),
      press('consents-age'),
    ));
  it('P-Name: the name', () =>
    reads(
      /^Use 2 to 50 letters/,
      'P-Name',
      none,
      type('name-input', '1'),
      press('profile-submit'),
    ));
  it('P-Name: the email', () =>
    reads(
      /^Enter a valid email/,
      'P-Name',
      none,
      type('email-input', 'x'),
      press('profile-submit'),
    ));
  it('P-Quiz1: the age', () => reads(/^Enter your age/, 'P-Quiz1', none, type('quiz-age', '150')));
  it('P-Quiz1: the salary', () =>
    reads(/^Enter an amount from/, 'P-Quiz1', none, type('quiz-salary-box', '1')));
  it('P-Quiz2: an amount', () =>
    reads(/^Enter an amount up to/, 'P-Quiz2', none, type('quiz-homeBills-box', '9999999999')));
  it('P-Setup: the salary', async () => {
    await quizNotTaken();
    await reads(/^Enter your monthly salary/, 'P-Setup', 'create', press('setup-save'));
  });
  it('P-Setup: the balance', () =>
    reads(/^Enter the money in your bank/, 'P-Setup', 'create', press('setup-save')));
  it('P-Setup, edit: the salary', () =>
    reads(
      /^Enter your monthly salary/,
      'P-Setup',
      'edit',
      type('salary-edit-salary', ''),
      press('salary-edit-save'),
    ));
  it('P-Entry: the amount', () =>
    reads(/^Enter an amount/, 'P-Entry', 'spend', press('entry-save')));
  it('P-Entry: the category', async () => {
    resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() })); // no usual one yet
    await reads(/^Pick a category/, 'P-Entry', 'spend', press('entry-save'));
  });
  it('P-Entry: where it came from', () =>
    reads(/^Pick where it came from/, 'P-Entry', 'income', press('entry-save')));
  it('P-Entry: the note', () =>
    reads(/^Use 40 characters/, 'P-Entry', 'spend', type('entry-note', 'a'.repeat(41))));
  it('P-VoiceText: an amount we couldn’t read', () =>
    reads(/^Add an amount/, 'P-VoiceText', 'empty', type('voice-text', 'Lunch')));
  it('P-Balance: the amount', () =>
    reads(/^Enter /, 'P-Balance', none, type('balance-amount', ''), press('balance-save')));
  it('P-BillEdit: the name', () => reads(/^Enter a name/, 'P-BillEdit', 'new', press('bill-save')));
  it('P-BillEdit: the amount', () =>
    reads(/^Enter an amount/, 'P-BillEdit', 'new', press('bill-save')));
  it('P-BillEdit: the due day', () =>
    reads(/^Pick a due day/, 'P-BillEdit', 'new', press('bill-save')));
  it('P-GoalEdit: what it is for', () =>
    reads(/^Pick what you’re saving for/, 'P-GoalEdit', 'new', press('goal-save')));
  it('P-GoalEdit: the name', () =>
    reads(
      /^Enter a name for your goal/,
      'P-GoalEdit',
      'new',
      press('goal-tile-other', 'goal-save'),
    ));
  it('P-GoalEdit: the target', () =>
    reads(/^Enter a target/, 'P-GoalEdit', 'new', press('goal-save')));
  it('P-Deposit: the amount', () =>
    reads(/^Enter an amount/, 'P-Deposit', none, press('deposit-save')));
  it('P-EMI: the amount', () =>
    reads(/^Enter an amount from/, 'P-EMI', none, type('emi-amount-box', '1')));
  it('P-EMI: the rate', () =>
    reads(/^Enter a rate from/, 'P-EMI', none, type('emi-rate-box', '99')));
  it('P-ProfileEdit: the name', () =>
    reads(
      /^Use 2 to 50 letters/,
      'P-ProfileEdit',
      none,
      type('profile-name', '1'),
      press('profile-save'),
    ));
  it('P-ProfileEdit: the email', () =>
    reads(
      /^Check the email/,
      'P-ProfileEdit',
      none,
      type('profile-email', 'x'),
      press('profile-save'),
    ));
  it('P-PhoneChange: the number', () =>
    reads(
      /^Enter a 10-digit/,
      'P-PhoneChange',
      none,
      type('phone-change-phone', '1234567890'),
      press('phone-change-send-code'),
    ));
});

describe('Needs internet, as the phone goes offline', () => {
  it.each([
    ['P-Phone', none],
    ['P-Setup', 'create'],
    ['P-Balance', none],
    ['P-StmtUpload', none],
    ['P-PlanInputs', none],
  ])('%s', (id, part) => reads(/^Needs internet/, id, part, offline));

  // These learn it from their own request, on a later visit, and show the last copy.
  it.each(['P-Bills', 'P-Goals', 'P-GoalDetail', 'P-Rewards', 'P-Themes', 'P-FreezeSheet'])(
    '%s',
    async (id) => {
      await show(find(id));
      await screen.unmount();
      announce.mockClear();
      await offline();
      await reads(/^Needs internet/, id);
    },
  );
});

describe('a save or an action that failed', () => {
  it.each<[string, string | undefined, ((user: User) => Promise<unknown>)[]]>([
    ['P-Phone', none, [type('phone-input', '9876543210'), press('phone-submit')]],
    ['P-Name', none, [type('name-input', 'Priya'), press('profile-submit')]],
    ['P-Setup', 'create', [type('setup-balance', '5000'), press('setup-save')]],
    [
      'P-Setup',
      'edit',
      [
        type('salary-edit-salary', '60000'),
        press('salary-edit-save', 'salary-edit-confirm-confirm'),
      ],
    ],
    ['P-Balance', none, [type('balance-amount', '5000'), press('balance-save')]],
    ['P-BillEdit', 'edit', [type('bill-amount', '5000'), press('bill-save')]],
    ['P-Bills', none, [pressFirst('Skip this month')]],
    ['P-GoalEdit', 'edit', [type('goal-target', '90000'), press('goal-save')]],
    ['P-GoalDetail', none, [pressFirst('Delete'), press('delete-goal-confirm')]],
    ['P-CheckIn', none, [press(...Array<string>(4).fill('check-in-next'), 'check-in-done')]],
    ['P-ProfileEdit', none, [type('profile-name', 'Priya S'), press('profile-save')]],
    [
      'P-PhoneChange',
      none,
      [type('phone-change-phone', '9876543210'), press('phone-change-send-code')],
    ],
    ['P-Reminders', none, [press('reminders-bills-switch')]],
    [
      'P-Export',
      none,
      [
        press('export-request'),
        type('export-otp-phone', '9876543210'),
        press('export-otp-send-code'),
      ],
    ],
    ['P-FreezeSheet', none, [press('rewards-freeze-confirm')]],
    [
      'P-CategoryMap',
      none,
      [press('category-map-food', 'category-map-picker-food-family', 'category-map-save')],
    ],
  ])('%s, %s', (id, part, steps) =>
    reads(/(went wrong|couldn.t save)/, id, part, writesFail, ...steps),
  );
});

describe('a screen that did not load', () => {
  it.each([
    'P-Plan',
    'P-Level',
    'P-PlanInputs',
    'P-Bills',
    'P-Goals',
    'P-GoalDetail',
    'P-Insights',
    'P-Bucket',
    'P-CategoryMap',
    'P-DayMap',
    'P-MoneyType',
    'P-MoneyTypeReveal',
    'P-Grade',
    'P-MonthlyRead',
    'P-CheckIn',
    'P-Rewards',
    'P-CoinHistory',
    'P-Themes',
    'P-CyclePicker',
    'P-You',
    'P-ProfileEdit',
    'P-Reminders',
    'P-Privacy',
    'P-Referral',
  ])('%s', async (id) => {
    const s = find(id, EVERY_SCREEN.find((e) => e.id === id)?.part);
    fetchMock.mockImplementation(async () => replies(500, 'internal', ''));
    await renderRouter('./src/app', { initialUrl: s.open as string });
    await isRead(/(went wrong|couldn.t load)/);
  });
});
