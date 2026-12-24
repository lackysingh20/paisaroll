/**
 * Offline, no tap ends in an error (screens.md legend, O: "actions that need the server are disabled
 * with a reason"). On every screen with an O state, every control still on is pressed and every
 * field's keyboard is submitted, and none of them may try to change anything on the server.
 * `screen-states.test.tsx` checks the reason each screen gives.
 */
import { act, fireEvent, screen, userEvent } from '@testing-library/react-native';
import * as Network from 'expo-network';
import * as WebBrowser from 'expo-web-browser';
import { Linking, Share } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';

import {
  endEveryScreen,
  type EveryScreen,
  everyScreen,
  show,
  startEveryScreen,
} from './testing/every-screen';
import { screensColumn } from './testing/screens-doc';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: null })),
}));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
}));

const fetchMock = platformFetch as jest.Mock;

beforeEach(async () => {
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  jest
    .spyOn(WebBrowser, 'openBrowserAsync')
    .mockResolvedValue({ type: WebBrowser.WebBrowserResultType.OPENED });
  await startEveryScreen();
});
afterEach(endEveryScreen);

type Node = ReturnType<typeof screen.getByTestId>;
/** On a tab that isn't the open one. */
function hidden(node: Node): boolean {
  for (let p: Node | null = node; p; p = p.parent)
    if (p.props.pointerEvents === 'none' && /^RNSTabsScreen/.test(String(p.type))) return true;
  return false;
}
const ROLES = ['button', 'link', 'switch', 'checkbox', 'radio', 'tab'] as const;
const controls = () =>
  ROLES.flatMap((role) => screen.queryAllByRole(role)).filter(
    (c) => !hidden(c) && !c.props.accessibilityState?.disabled,
  );
const fields = () =>
  screen.queryAllByTestId(/./).filter((n) => n.type === 'TextInput' && !hidden(n));
const nameOf = ({ props }: Node) => String(props.testID ?? props.accessibilityLabel);
const path = () =>
  (screen as unknown as { getPathnameWithParams(): string }).getPathnameWithParams();

/** What was sent to change something since the phone went offline. */
let sent: string[];
type Step = () => Promise<void>;
/** Opens it, does `steps` with the phone still online, then loses the connection. */
async function showOffline(s: EveryScreen, steps: Step[]) {
  await show(s);
  for (const step of steps) await step();
  sent = [];
  fetchMock.mockImplementation(async (req: Request) => {
    if (req.method !== 'GET') sent.push(`${req.method} ${new URL(req.url).pathname}`);
    throw new TransportError('network');
  });
  await act(async () =>
    (Network.addNetworkStateListener as jest.Mock).mock.calls.forEach(([told]) =>
      told({ isConnected: false, isInternetReachable: false }),
    ),
  );
  await act(async () => void jest.advanceTimersByTime(3_000));
}
async function again(s: EveryScreen, steps: Step[]) {
  await screen.unmount();
  await endEveryScreen();
  createMMKV({ id: 'paisaroll.home' }).clearAll();
  await startEveryScreen();
  await showOffline(s, steps);
}

async function tapsThatSend(s: EveryScreen, steps: Step[] = []): Promise<string[]> {
  const out: string[] = [];
  await showOffline(s, steps);
  const from = path();
  const count = controls().length;
  for (let i = 0; i < count; i++) {
    const control = controls()[i];
    if (!control) throw new Error(`control ${i} of ${count} is gone`);
    const name = nameOf(control);
    await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(control);
    await act(async () => void jest.advanceTimersByTime(1_000));
    if (sent.length > 0) out.push(`${name}: ${sent.join(', ')}`);
    if (sent.length === 0 && path() === from && controls().length === count) continue;
    if (i < count - 1) await again(s, steps);
  }
  await again(s, steps);
  for (const field of fields()) {
    await act(async () => void fireEvent(field, 'submitEditing'));
    await act(async () => void jest.advanceTimersByTime(1_000));
    if (sent.length > 0) out.push(`${nameOf(field)}, keyboard: ${sent.join(', ')}`);
    sent = [];
  }
  return out;
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const settle = () => act(async () => void jest.advanceTimersByTime(1_000));
const press =
  (...ids: string[]): Step =>
  async () => {
    for (const id of ids) {
      const named = !/^[a-z0-9_-]+$/.test(id);
      const found = named
        ? await screen.findAllByRole('button', { name: id })
        : await screen.findAllByTestId(id);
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
/** From here on, `route` ("GET /goals") answers with this; the rest as before. */
const answers =
  (route: string, body: unknown): Step =>
  async () => {
    const before = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (req: Request) =>
      `${req.method} ${new URL(req.url).pathname}` === route ? Response.json(body) : before(req),
    );
  };
const codeSent = answers('POST /auth/otp/send', { otpRequestId: 'o1', resendAfterSeconds: 0 });
const provesNumber = (prefix: string): Step[] => [
  codeSent,
  type(`${prefix}-phone`, '9876543210'),
  press(`${prefix}-send-code`),
  type(`${prefix}-code`, '123456'),
];
const STATEMENT = '0193a1b2-0000-7000-8000-0000000000bb';

/** Filled in, or with a question open, when the connection goes. */
const PART_WAY: [string, string, Step[]][] = [
  ['P-Phone, a number typed', 'P-Phone', [type('phone-input', '9876543210')]],
  [
    'P-Consent, all ticked',
    'P-Consent',
    [press('consents-age', 'consents-terms', 'consents-updates')],
  ],
  ['P-Name, a name typed', 'P-Name', [type('name-input', 'Asha')]],
  ['P-Setup, a new salary', 'P-Setup, edit', [type('salary-edit-salary', '90000')]],
  [
    'P-Setup, asked to confirm the salary',
    'P-Setup, edit',
    [type('salary-edit-salary', '90000'), press('salary-edit-save')],
  ],
  ['P-Balance, an amount typed', 'P-Balance', [type('balance-amount', '9000')]],
  ['P-Bills, paying one', 'P-Bills', [press('bill-mark-paid', 'mark-paid-one-by-one-yes')]],
  ['P-BillEdit, asked to delete', 'P-BillEdit, edit', [press('Delete')]],
  ['P-GoalDetail, a new date chosen', 'P-GoalDetail', [press('goal-date-later')]],
  ['P-GoalDetail, asked to delete', 'P-GoalDetail', [press('Delete')]],
  [
    'P-CategoryMap, one moved',
    'P-CategoryMap',
    [press('category-map-food', 'category-map-picker-food-family')],
  ],
  [
    'P-CategoryMap, asked to confirm',
    'P-CategoryMap',
    [press('category-map-food', 'category-map-picker-food-family', 'category-map-save')],
  ],
  ['P-CategoryMap, asked to reset', 'P-CategoryMap', [press('category-map-reset')]],
  ['P-StmtReview, asked about the salary', 'P-StmtReview', [press('review-apply')]],
  ['P-Themes, asked to buy', 'P-Themes', [press('rewards-theme-buy-sunset')]],
  ['P-PhoneChange, a code typed', 'P-PhoneChange', provesNumber('phone-change')],
  ['P-Export, a code typed', 'P-Export', [press('export-request'), ...provesNumber('export-otp')]],
  ['P-Delete, a code typed', 'P-Delete', provesNumber('delete-otp')],
  [
    'P-Delete, asked for the last time',
    'P-Delete',
    [...provesNumber('delete-otp'), press('delete-otp-submit')],
  ],
  [
    'P-Privacy, asked to delete a statement',
    'P-Privacy',
    [press(`privacy-statement-delete-${STATEMENT}`)],
  ],
  ['P-Reminders, choosing a time', 'P-Reminders', [press('reminders-daily-time')]],
];

const states = screensColumn('States');
const screens = everyScreen.filter(
  ([, s]) => typeof s.open === 'string' && /(^|, )O( \(|,|$)/.test(states[s.id] ?? ''),
);

it('finds the screens with an O state', () => expect(screens.length).toBeGreaterThan(40));

it.each(screens)(
  '%s: offline, no tap tries the server',
  async (_, s) => expect(await tapsThatSend(s)).toEqual([]),
  60_000,
);

it.each(PART_WAY)(
  '%s: offline, no tap tries the server',
  async (_, name, steps) => {
    const s = everyScreen.find(([n]) => n === name)![1];
    expect(await tapsThatSend(s, steps)).toEqual([]);
  },
  60_000,
);

it('P-OTP: a code typed offline waits, and is checked once when the connection is back', async () => {
  await showOffline(everyScreen.find(([n]) => n === 'P-Phone')![1], [
    codeSent,
    type('phone-input', '9876543210'),
    press('phone-submit'),
  ]);
  await type('otp-input', '123456')();
  await act(async () => void fireEvent(screen.getByTestId('otp-input'), 'submitEditing'));
  await settle();
  expect(sent).toEqual([]);
  expect(screen.getByText('Needs internet')).toBeOnTheScreen();
  expect(screen.getByTestId('otp-input').props.value).toBe('123456');
  await act(async () =>
    (Network.addNetworkStateListener as jest.Mock).mock.calls.forEach(([told]) =>
      told({ isConnected: true, isInternetReachable: true }),
    ),
  );
  await settle();
  expect(sent).toEqual(['POST /auth/otp/verify']);
});
