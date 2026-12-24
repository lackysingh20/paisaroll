/**
 * Where screen-reader focus is once an action has finished, on the busiest screens (day five, lane A;
 * docs/design/accessibility.md §3.4): a saved sheet goes back to the control that opened it, a refused
 * one leaves focus on its button, a toast moves nothing, and data that arrives, from a sync or a
 * refresh, keeps the control under the reader's finger. What opens and closes without an action is in
 * core/shell/return-focus.test.tsx.
 */
import { act, fireEvent, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo, TextInput } from 'react-native';

import { platformFetch } from '@/core/api/platform-fetch';
import type { Outbox } from '@/core/outbox';

import { createMemoryOutbox, resetEntriesOutboxForTests } from './spends/testing/memory-outbox';
import { endEveryScreen, startEveryScreen } from './testing/every-screen';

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
// As in core/shell/return-focus.test.tsx: the instance, to see which view gets focus.
jest.mock('react-native/Libraries/ReactNative/RendererProxy', () => ({
  ...jest.requireActual('react-native/Libraries/ReactNative/RendererProxy'),
  findNodeHandle: (ref: unknown) => ref,
}));

const GOAL = '0193a1b2-0000-7000-8000-000000000001';
const EF = '0193a1b2-0000-7000-8000-0000000000ef';
const BILL = '0193a1b2-0000-7000-8000-0000000000b1';
const fetchMock = platformFetch as jest.Mock;

let outbox: Outbox;
let entry: string;
let focus: jest.SpyInstance;
type Target = { props: { testID?: string; accessibilityLabel?: string } };
const focused = () => {
  const to = focus.mock.calls.map(([n]) => {
    const { testID, accessibilityLabel } = (n as Target).props;
    return testID ?? accessibilityLabel;
  });
  focus.mockClear();
  return to;
};
const settle = async () => {
  for (let i = 0; i < 2; i++) await act(async () => void jest.advanceTimersByTime(1_500));
};
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const press = async (id: string) => {
  await user().press(await screen.findByTestId(id));
  await settle();
};
const type = async (id: string, text: string) => {
  const box = await screen.findByTestId(id);
  await user().clear(box);
  await user().type(box, text);
};
/** From here on, `route` answers with this. */
function answers(route: string, status: number, body: unknown) {
  const before = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (req: Request) =>
    `${req.method} ${new URL(req.url).pathname}` === route
      ? new Response(JSON.stringify(body), {
          status,
          headers: { 'content-type': 'application/json' },
        })
      : before(req),
  );
}

beforeEach(async () => {
  await startEveryScreen();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  focus = jest
    .spyOn(AccessibilityInfo, 'setAccessibilityFocus')
    .mockClear()
    .mockImplementation(() => undefined);
  outbox = createMemoryOutbox();
  entry = outbox.createEntry({
    type: 'expense',
    amountPaise: 25_000,
    category: 'food',
    note: 'Lunch',
    entryDate: '2026-12-10',
    source: 'manual',
  }).id;
  resetEntriesOutboxForTests(outbox);
});
afterEach(async () => {
  await endEveryScreen();
});

const open = async (path: string) => {
  await renderRouter('./src/app', { initialUrl: path });
  await settle();
  focused();
};

describe('after Save, focus is back on what opened it', () => {
  const balance = async () => {
    answers('PUT /tracker/balance', 200, {});
    await type('balance-amount', '5000');
    await press('balance-save');
  };
  const deposit = (id: string) => async () => {
    answers(`POST /goals/${id}/deposits`, 201, {
      deposit: { id: 'd', amountPaise: 50_000, depositDate: '2026-12-10', createdAt: '' },
      goal: {},
      milestonesCrossed: [],
      coinsAwarded: 0,
      levelChange: null,
    });
    await type('deposit-amount', '500');
    await press('deposit-save');
  };
  const bill = async () => {
    answers(`PATCH /bills/${BILL}`, 200, {});
    await type('bill-name', 'House rent');
    await press('bill-save');
  };
  const spend = async () => {
    await type('entry-amount', '90');
    await press('entry-save');
  };

  it.each([
    ['P-Home', '/', 'card-edit', balance],
    ['P-Spends', '/spends', 'card-edit', balance],
    ['P-Spends', '/spends', 'spends-goal-add', deposit(EF)],
    ['P-Goals', '/goals', `goal-add-${GOAL}`, deposit(GOAL)],
    ['P-GoalDetail', `/goals/${GOAL}`, 'goal-add-money', deposit(GOAL)],
    ['P-Bills', '/bills', `bill-row-${BILL}`, bill],
    [
      'P-You',
      '/you',
      'you-profile-edit',
      async () => {
        answers('PATCH /me', 200, { name: 'Priya S', phoneMasked: '', email: null });
        await type('profile-name', 'Priya S');
        await press('profile-save');
      },
    ],
  ] as const)('%s (%s), %s', async (_, path, control, save) => {
    await open(path);
    await press(control);
    expect(screen.queryByTestId(control)).toBeNull();
    focused();
    await save();
    expect(await screen.findByTestId(control)).toBeOnTheScreen();
    expect(focused()).toEqual([control]);
  });

  it.each([
    ['P-Home', '/'],
    ['P-Spends', '/spends'],
  ])('%s, a spend from the add sheet: the + button', async (_, path) => {
    await open(path);
    await press('add-button');
    await press('add-spend');
    focused();
    await spend();
    expect(focused()).toEqual(['add-button']);
  });

  it('P-Spends, an entry that was edited: its row', async () => {
    await open('/spends');
    await press(`entry-${entry}`);
    focused();
    await spend();
    expect(focused()).toEqual([`entry-${entry}`]);
  });
});

describe('closed without saving, these go back too', () => {
  it.each([
    ['/bills', `bill-row-${BILL}`],
    ['/you', 'you-profile-edit'],
    [`/goals/${GOAL}`, 'goal-add-money'],
    ['/spends?view=insights', 'insights-money-type-open'],
    ['/insights/money-type/reveal', 'money-type-reveal-share'],
  ])('%s, %s', async (path, control) => {
    await open(path);
    await press(control);
    focused();
    await act(async () => router.back());
    await settle();
    expect(focused()).toEqual([control]);
  });
});

describe('a save the server refuses leaves focus on its button', () => {
  it.each([
    ['P-BillEdit', `/bills/${BILL}`, `PATCH /bills/${BILL}`, 'bill-name', 'House', 'bill-save'],
    ['P-ProfileEdit', '/you/profile', 'PATCH /me', 'profile-name', 'Priya S', 'profile-save'],
    ['P-Balance', '/balance', 'PUT /tracker/balance', 'balance-amount', '5000', 'balance-save'],
  ])('%s', async (_, path, route, box, words, save) => {
    answers(route, 500, { error: { code: 'internal', message: '' } });
    await open(path);
    await type(box, words);
    const button = screen.getByTestId(save);
    await press(save);
    // The same view, so a screen reader is still on it; the error itself is announced.
    expect(screen.getByTestId(save)).toBe(button);
    expect(button).toBeEnabled();
    expect(focused()).toEqual([]);
  });
});

describe('a save with something missing or wrong goes to the first field in error', () => {
  it.each([
    ['P-Entry, amount', '/entry/new?type=expense', {}, 'entry-save', 'entry-amount'],
    [
      'P-Entry, note',
      '/entry/new?type=expense',
      { 'entry-amount': '90', 'entry-note': 'x'.repeat(61) },
      'entry-save',
      'entry-note',
    ],
    ['P-Balance', '/balance', {}, 'balance-save', 'balance-amount'],
    ['P-Deposit', `/goals/${GOAL}/deposit?mode=deposit`, {}, 'deposit-save', 'deposit-amount'],
    ['P-BillEdit, name', '/bills/new', {}, 'bill-save', 'bill-name'],
    ['P-BillEdit, amount', '/bills/new', { 'bill-name': 'Rent' }, 'bill-save', 'bill-amount'],
    ['P-GoalEdit', `/goals/${GOAL}/edit`, { 'goal-target': '' }, 'goal-save', 'goal-target'],
    ['P-ProfileEdit, name', '/you/profile', { 'profile-name': '' }, 'profile-save', 'profile-name'],
    [
      'P-ProfileEdit, email',
      '/you/profile',
      { 'profile-email': 'asha' },
      'profile-save',
      'profile-email',
    ],
  ] as [string, string, Record<string, string>, string, string][])(
    '%s',
    async (_, path, words, save, field) => {
      await open(path);
      for (const [box, text] of Object.entries(words))
        await fireEvent.changeText(await screen.findByTestId(box), text);
      const went: unknown[] = [];
      const spy = jest
        .spyOn(TextInput.prototype ?? {}, 'focus' as never)
        .mockImplementation(function (this: { props: { testID?: string } }) {
          went.push(this.props.testID);
        } as never);
      await press(save);
      spy.mockRestore();
      expect(went).toEqual([field]);
    },
  );
});

describe('data that arrives moves nothing and keeps the control in place', () => {
  it.each([
    ['P-Home', '/', 'home-bridge-open'],
    ['P-Plan', '/plan', 'plan-update'],
    ['P-Level', '/level', 'level-how'],
    ['P-Spends', '/spends', 'card-edit'],
    ['P-Insights', '/spends?view=insights', 'insights-grade-open'],
    ['P-Goals', '/goals', `goal-${GOAL}`],
    ['P-GoalDetail', `/goals/${GOAL}`, 'goal-add-money'],
    ['P-Bills', '/bills', `bill-row-${BILL}`],
    ['P-You', '/you', 'you-row-level'],
  ])('%s: coming back to it, which loads it again', async (_, path, control) => {
    await open(path);
    const before = await screen.findByTestId(control);
    await act(async () => router.push('/rewards/history'));
    await settle();
    await act(async () => router.back());
    await settle();
    expect(screen.getByTestId(control)).toBe(before);
    expect(focused()).toEqual([]);
  });

  it.each([
    ['P-Spends', '/spends'],
    ['P-EntryList', '/entries'],
  ])('%s: an entry whose state changes is the same row', async (_, path) => {
    await open(path);
    const row = screen.getByTestId(`entry-${entry}`);
    await act(async () => void outbox.updateEntry(entry, { note: 'Lunch with Asha' }));
    await settle();
    expect(screen.getByTestId(`entry-${entry}`)).toBe(row);
    expect(focused()).toEqual([]);
  });
});

describe('and so do the rest of the forms', () => {
  /** Where the keyboard, then the screen reader, went. */
  const goesTo = async (act: () => Promise<void>) => {
    const went: unknown[] = [];
    const spy = jest
      .spyOn(TextInput.prototype ?? {}, 'focus' as never)
      .mockImplementation(function (this: { props: { testID?: string } }) {
        went.push(this.props.testID);
      } as never);
    focused();
    await act();
    spy.mockRestore();
    return [...went, ...focused()];
  };

  it.each([
    ['P-PhoneChange', '/you/phone', 'phone-change'],
    ['P-Export', '/you/privacy/export', 'export-otp'],
    ['P-Delete', '/you/privacy/delete', 'delete-otp'],
  ])('%s, a number that can’t be one', async (_, path, form) => {
    await open(path);
    if (path.endsWith('export')) await press('export-request');
    await fireEvent.changeText(await screen.findByTestId(`${form}-phone`), '1234567890');
    expect(await goesTo(() => press(`${form}-send-code`))).toEqual([`${form}-phone`]);
  });

  it('P-Bills, Mark paid without an amount', async () => {
    await open('/bills');
    await user().press(screen.getAllByTestId('bill-mark-paid')[1]!); // Rent; a card bill asks first
    await settle();
    await fireEvent.changeText(screen.getByTestId('mark-paid-amount'), '');
    expect(await goesTo(() => press('mark-paid-confirm'))).toEqual(['mark-paid-amount']);
  });

  // Nothing to type in: the screen reader goes to the first of the choices.
  it('P-BillEdit, no due day', async () => {
    await open('/bills/new');
    await fireEvent.changeText(screen.getByTestId('bill-name'), 'Rent');
    await fireEvent.changeText(screen.getByTestId('bill-amount'), '12000');
    expect(await goesTo(() => press('bill-save'))).toEqual(['bill-due-day-1']);
  });

  it('P-GoalEdit, no kind of goal', async () => {
    await open('/goals/new');
    const first = screen.getAllByTestId(/^goal-tile-/)[0]!.props.testID as string;
    expect(await goesTo(() => press('goal-save'))).toEqual([first]);
  });
});
