/**
 * No control leads to a screen docs/product/screens.md doesn't expect (day five, lane A): every
 * button and link on every screen is pressed, and the screen it opens must be named in this
 * screen's Exits, or name this one in its Entry points, or be in ALSO with the PRD section that
 * asks for it. `screen-exits.test.tsx` checks the other way round.
 */
import { act, screen, userEvent } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import { Linking, Share } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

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

beforeEach(startEveryScreen);
afterEach(endEveryScreen);

/** The screen at each route; the first that matches. */
const ROUTES: [RegExp, string][] = [
  [/^\/(\?|$)/, 'P-Home'],
  [/^\/spends\?view=insights/, 'P-Insights'],
  [/^\/spends/, 'P-Spends'],
  [/^\/quiz/, 'P-Quiz1'],
  [/^\/phone/, 'P-Phone'],
  [/^\/otp/, 'P-OTP'],
  [/^\/welcome/, 'P-Welcome'],
  [/^\/reveal/, 'P-Reveal'],
  [/^\/plan\/inputs/, 'P-PlanInputs'],
  [/^\/plan/, 'P-Plan'],
  [/^\/level$/, 'P-Level'],
  [/^\/add/, 'P-AddSheet'],
  [/^\/entry\//, 'P-Entry'],
  [/^\/entries/, 'P-EntryList'],
  [/^\/voice/, 'P-VoiceText'],
  [/^\/balance/, 'P-Balance'],
  [/^\/cycles/, 'P-CyclePicker'],
  [/^\/setup/, 'P-Setup'],
  [/^\/statement\/upload/, 'P-StmtUpload'],
  [/^\/statement\/.*review/, 'P-StmtReview'],
  [/^\/bills\/./, 'P-BillEdit'],
  [/^\/bills/, 'P-Bills'],
  [/^\/goals\/.*deposit/, 'P-Deposit'],
  [/^\/goals\/(new|.*edit)/, 'P-GoalEdit'],
  [/^\/goals\/./, 'P-GoalDetail'],
  [/^\/goals/, 'P-Goals'],
  [/^\/insights\/bucket/, 'P-Bucket'],
  [/^\/insights\/daymap/, 'P-DayMap'],
  [/^\/insights\/money-type$/, 'P-MoneyType'],
  [/^\/insights\/grade/, 'P-Grade'],
  [/^\/categories/, 'P-CategoryMap'],
  [/^\/monthly-read/, 'P-MonthlyRead'],
  [/^\/share/, 'P-Share'],
  [/^\/check-in/, 'P-CheckIn'],
  [/^\/rewards\/freeze/, 'P-FreezeSheet'],
  [/^\/rewards\/streak/, 'P-StreakSheet'],
  [/^\/rewards\/badge/, 'P-BadgeSheet'],
  [/^\/rewards\/history/, 'P-CoinHistory'],
  [/^\/rewards\/themes/, 'P-Themes'],
  [/^\/rewards/, 'P-Rewards'],
  [/^\/invite/, 'P-Referral'],
  [/^\/tools\/emi/, 'P-EMI'],
  [/^\/you\/profile/, 'P-ProfileEdit'],
  [/^\/you\/phone/, 'P-PhoneChange'],
  [/^\/you\/salary/, 'P-Setup'],
  [/^\/you\/reminders/, 'P-Reminders'],
  [/^\/you\/privacy\/export/, 'P-Export'],
  [/^\/you\/privacy\/delete/, 'P-Delete'],
  [/^\/you\/privacy/, 'P-Privacy'],
  [/^\/you\/help\/./, 'P-FAQ'],
  [/^\/you\/help/, 'P-Help'],
  [/^\/you\/legal/, 'P-Legal'],
  [/^\/you\/licences/, 'P-Licences'],
];
const idOf = (path: string) => ROUTES.find(([r]) => r.test(path))?.[1] ?? path;

/** Exits asked for elsewhere that no row of screens.md names, and where. */
const ALSO: Record<string, string> = {
  'P-Phone → P-Welcome': 'Close, when nothing is underneath',
  'P-OTP → P-Welcome': 'opened with no number, so with no P-Phone underneath',
  'P-Level → P-Deposit': 'interaction-pass LV1, "Add money"',
  'P-Home → P-Balance': 'PRD §6.6 row 2, "Edit" on the balance card, which Home shows too',
  'P-Home → P-EntryList': 'interaction-pass HM2, "Spent" on the balance card',
  'P-Home → P-Bucket': 'interaction-pass HM2, "Lifestyle left" on the balance card',
  'P-Home → P-CheckIn': 'P-CheckIn’s entry point "Home card"',
  'P-Spends → P-Bucket': 'interaction-pass HM2, "Lifestyle left" on the balance card',
  'P-Spends → P-GoalDetail': 'PRD §6.6 row 3',
  'P-Spends → P-Deposit': 'interaction-pass GL1',
  'P-CyclePicker → P-EntryList': 'its exit "Selects a past cycle"',
  'P-Insights → P-CyclePicker': 'PRD §8.2 row 8, "Past months"',
  'P-Insights → P-PlanInputs': 'P-PlanInputs’ entry point "Update your plan"',
  'P-Rewards → P-Entry': 'interaction-pass RW2',
  'P-Rewards → P-GoalEdit': 'interaction-pass RW2',
  'P-StreakSheet → P-FreezeSheet': 'its exit "Get a freeze"',
  'P-You → P-Goals': 'PRD §10.1, "My goals"',
  'P-FAQ → P-Help': 'its exits Back and contact',
};

/** Drawn over or in another screen, whose controls the test sees too. */
const OVER: Record<string, string> = { 'P-HowCalc': 'P-Reveal', 'P-FirstSpend': 'P-Home' };

const exits = screensColumn('Exits');
const entries = screensColumn('Entry points');
const names = (cell: string | undefined, id: string) =>
  new RegExp(`${id}(?![A-Za-z0-9])`).test(cell ?? '');
const documented = (screenId: string, to: string) => {
  const from = OVER[screenId] ?? screenId;
  return names(exits[from], to) || names(entries[to], from) || `${from} → ${to}` in ALSO;
};

type Node = ReturnType<typeof screen.getByTestId>;
/** On a tab that isn't the open one. */
function hidden(node: Node): boolean {
  for (let p: Node | null = node; p; p = p.parent)
    if (p.props.pointerEvents === 'none' && /^RNSTabsScreen/.test(String(p.type))) return true;
  return false;
}
const controls = () =>
  (['button', 'link'] as const)
    .flatMap((role) => screen.queryAllByRole(role))
    .filter((c) => !hidden(c) && !c.props.accessibilityState?.disabled);
const path = () =>
  (screen as unknown as { getPathnameWithParams(): string }).getPathnameWithParams();

/** As new: some screens show once, and pressing a control has shown them. */
async function again(s: EveryScreen) {
  await screen.unmount();
  await endEveryScreen();
  createMMKV({ id: 'paisaroll.home' }).clearAll();
  await startEveryScreen();
  await show(s);
}

/** Every screen a control on `s` opens. */
async function opened(s: EveryScreen): Promise<string[]> {
  const out = new Set<string>();
  await show(s);
  const from = path();
  const count = controls().length;
  for (let i = 0; i < count; i++) {
    const control = controls()[i];
    if (!control) throw new Error(`control ${i} of ${count} is gone`);
    await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(control);
    await act(async () => void jest.advanceTimersByTime(1_000));
    if (path() !== from) out.add(path());
    // The same screen, unchanged: the next one can be pressed on it.
    if (path() === from && controls().length === count) continue;
    if (i === count - 1) break;
    await again(s);
  }
  return [...out];
}

// Opened from another screen: its controls are the other screen's too.
const screens = everyScreen.filter(([, s]) => typeof s.open === 'string');

it.each(screens)(
  '%s: opens only the screens the docs name',
  async (_, s) => {
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    jest
      .spyOn(WebBrowser, 'openBrowserAsync')
      .mockResolvedValue({ type: WebBrowser.WebBrowserResultType.OPENED });
    // Home is under a screen opened on its own: Close, Back and Done lead there.
    const to = (await opened(s)).map(idOf).filter((id) => id !== s.id && id !== 'P-Home');
    expect([...new Set(to)].filter((id) => !documented(s.id, id))).toEqual([]);
  },
  60_000,
);
