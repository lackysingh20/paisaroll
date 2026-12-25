/**
 * The controls the end-to-end flows used to find by their wording have test IDs (ADR 0900), so a
 * copy change doesn't break a flow. Each is found here by its ID, does its job, and keeps its words.
 */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { platformFetch } from '@/core/api/platform-fetch';

import type { Goal } from './goals/model/goals';
import { homeRoutes, NOW, serve, signIn, signOut } from './home/testing/signed-in-home';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from './spends/testing/memory-outbox';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const CARD_BILL = {
  id: '0193a1b2-0000-7000-8000-000000000006',
  name: 'HDFC Credit Card',
  amountPaise: 1_250_000,
  dueDay: 15,
  repeatsMonthly: true,
  category: 'bills',
  remind: true,
  source: 'manual',
  nextDueDate: '2026-12-15',
  current: { dueDate: '2026-12-15', status: 'unpaid', settledOn: null },
};
const ACHIEVED: Goal = {
  id: '0193a1b2-0000-7000-8000-000000000001',
  kind: 'custom',
  tile: 'new_phone',
  name: 'New phone',
  targetPaise: 1_500_000,
  savedPaise: 1_500_000,
  openingPaise: 0,
  targetDate: '2027-03-10',
  etaMonths: null,
  monthlyTargetPaise: 150_000,
  dailyTargetPaise: 5_000,
  milestonesReached: [25, 50, 75, 100],
  status: 'achieved',
  createdAt: '2026-11-01T10:00:00+05:30',
  achievedAt: '2026-12-01T10:00:00+05:30',
};

let outbox: Outbox;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const open = (initialUrl: string) => renderRouter('./src/app', { initialUrl });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  await signIn();
  outbox = createMemoryOutbox({ now: () => NOW });
  resetEntriesOutboxForTests(outbox);
  serve(
    homeRoutes({
      'GET /bills': { status: 200, body: { bills: [CARD_BILL] } },
      'GET /goals': { status: 200, body: { goals: [ACHIEVED] } },
    }),
  );
});
afterEach(async () => {
  jest.useRealTimers();
  await signOut();
});

it('the See all entries filter chips', async () => {
  const on = { entryDate: '2026-12-10', source: 'manual' } as const;
  outbox.createEntry({
    type: 'expense',
    amountPaise: 25_000,
    category: 'food',
    note: 'Lunch',
    ...on,
  });
  outbox.createEntry({ type: 'investment', amountPaise: 100_000, note: 'SIP', ...on });
  outbox.createEntry({
    type: 'income',
    amountPaise: 50_000,
    incomeKind: 'gift',
    note: 'Diwali',
    ...on,
  });
  await open('/entries');
  await screen.findByText('Lunch');
  for (const [value, label, shown] of [
    ['expense', 'Spends', ['Lunch']],
    ['income', 'Income', ['Diwali']],
    ['investment', 'Investments', ['SIP']],
    ['all', 'All', ['Lunch', 'SIP', 'Diwali']],
  ] as const) {
    const chip = screen.getByTestId(`entry-list-filter-${value}`);
    expect(chip).toHaveTextContent(label);
    await user().press(chip);
    expect(chip).toBeChecked();
    for (const note of ['Lunch', 'SIP', 'Diwali'])
      expect(screen.queryAllByText(note)).toHaveLength(
        (shown as readonly string[]).includes(note) ? 1 : 0,
      );
  }
});

// j17-bills opens P-BillEdit by its link for want of this one.
it.each<[string, object[]]>([
  ['with no bills yet', []],
  ['under the list', [CARD_BILL]],
])('Add a bill on P-Bills, %s', async (_, bills) => {
  serve(homeRoutes({ 'GET /bills': { status: 200, body: { bills } } }));
  const app = await open('/bills');
  const add = await screen.findByTestId('bills-add');
  expect(add).toHaveTextContent('Add a bill');
  await user().press(add);
  await waitFor(() => expect(app.getPathname()).toBe('/bills/new'));
});

it('Yes and No on a card bill', async () => {
  await open('/bills');
  await user().press(await screen.findByTestId('bill-mark-paid'));
  const no = await screen.findByTestId('mark-paid-one-by-one-no');
  expect(no).toHaveTextContent('No');
  await user().press(no);
  expect(screen.getByTestId('category-shopping')).toBeOnTheScreen();
  const yes = screen.getByTestId('mark-paid-one-by-one-yes');
  expect(yes).toHaveTextContent('Yes');
  await user().press(yes);
  expect(screen.queryByTestId('category-shopping')).toBeNull();
  expect(yes).toBeChecked();
});

it('the days of the date picker', async () => {
  await open('/entry/new');
  await user().press(await screen.findByTestId('entry-date'));
  const yesterday = await screen.findByTestId('entry-date-option-2026-12-09');
  expect(yesterday).toHaveTextContent('Yesterday');
  await user().press(yesterday);
  await waitFor(() =>
    expect(screen.getByTestId('entry-date')).toHaveAccessibleName('Date, Yesterday'),
  );
});

it('the Achieved group on P-Goals', async () => {
  await open('/goals');
  const group = await screen.findByTestId('goals-achieved-toggle');
  expect(group).toHaveTextContent('Achieved (1)');
  await user().press(group);
  expect(screen.getByTestId(`goal-achieved-${ACHIEVED.id}`)).toBeOnTheScreen();
});

it('Start your emergency fund on P-Goals', async () => {
  const app = await open('/goals');
  const start = await screen.findByTestId('goals-ef-start');
  expect(start).toHaveTextContent('Start your emergency fund');
  await user().press(start);
  await waitFor(() => expect(app.getPathname()).toBe('/goals/new'));
});

it.each([
  ['P-Share, identity', '/share/identity', 'share-close', 'Close'],
  ['P-Share, money type', '/share/money-type', 'share-close', 'Close'],
  ['P-CheckIn', '/check-in', 'check-in-close', 'Close'],
  ['P-Bucket', '/insights/bucket/daily_needs', 'bucket-back', 'Back'],
  ['P-DayMap', '/insights/daymap', 'daymap-back', 'Back'],
  ['P-GoalDetail', `/goals/${ACHIEVED.id}`, 'goal-detail-close', 'Close'],
  ['P-Bills', '/bills', 'bills-close', 'Close'],
])('leaving %s', async (_, url, id, label) => {
  const app = await open('/home');
  await screen.findByTestId('home-greeting');
  await act(async () => router.push(url as '/'));
  const button = await screen.findByTestId(id);
  expect(button).toHaveTextContent(label);
  await user().press(button);
  await waitFor(() => expect(app.getPathname()).not.toBe(url));
});

it('Delete on P-GoalDetail', async () => {
  await open(`/goals/${ACHIEVED.id}`);
  const button = await screen.findByTestId('goal-detail-delete');
  expect(button).toHaveTextContent('Delete');
  await user().press(button);
  expect(await screen.findByTestId('delete-goal-confirm')).toBeOnTheScreen();
});

it('Resend code on P-OTP', async () => {
  await signOut();
  serve({
    'POST /auth/otp/send': {
      status: 202,
      body: {
        otpRequestId: ACHIEVED.id,
        channel: 'sms',
        expiresInSeconds: 300,
        resendAfterSeconds: 0,
      },
    },
  });
  const sends = () =>
    jest
      .mocked(platformFetch)
      .mock.calls.filter(([req]) => new URL((req as Request).url).pathname === '/auth/otp/send');
  await open('/phone');
  await user().type(await screen.findByTestId('phone-input'), '9876543210');
  await user().press(screen.getByRole('button', { name: 'Send code' }));
  const button = await screen.findByTestId('otp-resend');
  expect(button).toHaveTextContent('Resend code');
  const before = sends().length;
  await user().press(button);
  await waitFor(() => expect(sends()).toHaveLength(before + 1));
});

it('Edit on P-GoalDetail', async () => {
  serve(
    homeRoutes({
      'GET /goals': {
        status: 200,
        body: { goals: [{ ...ACHIEVED, status: 'active', achievedAt: null }] },
      },
    }),
  );
  const app = await open(`/goals/${ACHIEVED.id}`);
  const button = await screen.findByTestId('goal-detail-edit');
  expect(button).toHaveTextContent('Edit');
  await user().press(button);
  await waitFor(() => expect(app.getPathname()).toBe(`/goals/${ACHIEVED.id}/edit`));
});

it('Get the code on WhatsApp and Change number on P-OTP', async () => {
  await signOut();
  serve({
    'POST /auth/otp/send': {
      status: 202,
      body: {
        otpRequestId: ACHIEVED.id,
        channel: 'sms',
        expiresInSeconds: 300,
        resendAfterSeconds: 0,
      },
    },
  });
  const app = await open('/phone');
  await user().type(await screen.findByTestId('phone-input'), '9876543210');
  await user().press(screen.getByTestId('phone-submit'));
  // WhatsApp is offered after the first code and two more (PRD §5.3).
  for (let i = 0; i < 2; i++) await user().press(await screen.findByTestId('otp-resend'));
  const whatsapp = await screen.findByTestId('otp-whatsapp');
  expect(whatsapp).toHaveTextContent('Get the code on WhatsApp');
  await user().press(whatsapp);
  await waitFor(async () => {
    const [last] = jest.mocked(platformFetch).mock.calls.at(-1)!;
    expect(await (last as Request).clone().json()).toMatchObject({ channel: 'whatsapp' });
  });
  const change = screen.getByTestId('otp-change-number');
  expect(change).toHaveTextContent('Change number');
  await user().press(change);
  await waitFor(() => expect(app.getPathname()).toBe('/phone'));
});
