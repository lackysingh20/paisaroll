/**
 * P-Spends goal card and upcoming bills, and the P-AddSheet goal-deposit row (PRD §6.6 rows 3 and
 * 5, §6.7).
 */
import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import type { Bill } from '@/features/bills/model/bills';
import type { Goal } from '@/features/goals/model/goals';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';

import { resetMemoryCacheForTests } from './data/remote';
import type { TrackerSummary } from './model/summary';
import { resetToastForTests } from './ui/Toast';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('@paisaroll/ui', () => ({ ...jest.requireActual('@paisaroll/ui'), haptic: jest.fn() }));

const APP = './src/app';
/** 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);

const SUMMARY: TrackerSummary = {
  asOf: new Date(NOW - 60_000).toISOString(),
  cycle: {
    start: '2026-12-01',
    end: '2026-12-31',
    nextSalaryDate: '2027-01-01',
    status: 'open',
    lateEntriesUntil: null,
  },
  balancePaise: 2_000_000,
  balanceUpdatedAt: new Date(NOW).toISOString(),
  outdated: null,
  billsDuePaise: 0,
  setAsidePaise: 0,
  leftUntilSalaryPaise: 2_000_000,
  perDayPaise: 90_909,
  daysToSalary: 22,
  spentPaise: 0,
  incomePaise: 0,
  lifestyleLeftPaise: null,
  beyondRollPaise: 0,
};

const PHONE: Goal = {
  id: '0193a1b2-0000-7000-8000-000000000001',
  kind: 'custom',
  tile: 'new_phone',
  name: 'New phone',
  targetPaise: 1_500_000,
  savedPaise: 600_000,
  openingPaise: 0,
  targetDate: '2027-03-10',
  etaMonths: null,
  monthlyTargetPaise: 150_000,
  dailyTargetPaise: 5_000,
  milestonesReached: [25],
  status: 'active',
  createdAt: '2026-11-01T10:00:00+05:30',
  achievedAt: null,
};
const EF: Goal = {
  ...PHONE,
  id: '0193a1b2-0000-7000-8000-0000000000ef',
  kind: 'emergency',
  tile: 'emergency_fund',
  name: 'Emergency fund',
  targetPaise: 5_000_000,
  savedPaise: 2_000_000,
  targetDate: null,
  etaMonths: 4,
};

const bill = (
  id: string,
  name: string,
  dueDate: string,
  status: Bill['current']['status'] = 'unpaid',
): Bill => ({
  id: `0193a1b2-0000-7000-8000-00000000000${id}`,
  name,
  amountPaise: 150_000,
  dueDay: +dueDate.slice(8, 10),
  repeatsMonthly: true,
  category: 'bills',
  remind: true,
  source: 'manual',
  nextDueDate: dueDate,
  current: { dueDate, status, settledOn: status === 'unpaid' ? null : '2026-12-03' },
});
const RENT = bill('1', 'Rent', '2026-12-20');
const WIFI = bill('2', 'Wifi', '2026-12-12');
const PHONE_BILL = bill('3', 'Phone', '2026-12-28');
const GYM = bill('4', 'Gym', '2026-12-30');
const GAS = bill('5', 'Gas', '2026-12-02', 'paid');

type Reply = { status: number; body?: unknown } | 'network';

function serve(routes: Record<string, Reply>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const reply = routes[`${req.method} ${new URL(req.url).pathname}`];
    if (reply === 'network') throw new TransportError('network');
    if (!reply) return new Response(null, { status: 404 });
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { 'content-type': 'application/json' },
    });
  });
}

function serveAll(goals: Goal[], bills: Bill[]) {
  serve({
    'GET /tracker/summary': { status: 200, body: SUMMARY },
    'GET /goals': { status: 200, body: { goals } },
    'GET /bills': { status: 200, body: { bills } },
  });
}

let outbox: Outbox;

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  resetMemoryCacheForTests();
  resetToastForTests();
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'test-refresh',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

async function openSpends() {
  await renderRouter(APP, { initialUrl: '/spends' });
  await screen.findByTestId('card-balance');
}

describe('goal card (PRD §6.6 row 3)', () => {
  it('shows the emergency fund first and opens it', async () => {
    serveAll([PHONE, EF], []);
    await openSpends();
    const card = await screen.findByTestId('spends-goal-card');
    expect(within(card).getByText('Emergency fund')).toBeOnTheScreen();
    await user().press(card);
    await waitFor(() => expect(screen).toHavePathname(`/goals/${EF.id}`));
  });

  it('otherwise the goal nearest its date, with saved of target and the month', async () => {
    serveAll([PHONE], []);
    await openSpends();
    const card = await screen.findByTestId('spends-goal-card');
    expect(within(card).getByText('New phone')).toBeOnTheScreen();
    expect(within(card).getByText(/₹6,000 of ₹15,000 · by Mar 2027/)).toBeOnTheScreen();
  });

  it('no goal: a "Set a goal" card that starts one', async () => {
    serveAll([{ ...PHONE, status: 'achieved' }], []);
    await openSpends();
    await user().press(await screen.findByTestId('spends-set-goal'));
    await waitFor(() => expect(screen).toHavePathname('/goals/new'));
  });
});

describe('upcoming bills (PRD §6.6 row 5)', () => {
  it('the next 3 unpaid bills due before salary, in calm words; See all opens P-Bills', async () => {
    serveAll([], [GYM, RENT, GAS, PHONE_BILL, WIFI, bill('6', 'January', '2027-01-05')]);
    await openSpends();
    const block = await screen.findByTestId('upcoming-bills');
    expect(within(block).getByTestId(`upcoming-bill-${WIFI.id}`)).toBeOnTheScreen();
    expect(within(block).getByText('Due in 2 days')).toBeOnTheScreen();
    expect(within(block).getByText('Rent')).toBeOnTheScreen();
    expect(within(block).getByText('Phone')).toBeOnTheScreen();
    expect(within(block).queryByText('Gym')).toBeNull();
    expect(within(block).queryByText('Gas')).toBeNull();
    expect(within(block).queryByText('January')).toBeNull();
    await user().press(screen.getByTestId('upcoming-bills-see-all'));
    await waitFor(() => expect(screen).toHavePathname('/bills'));
  });

  it('a bill row opens P-Bills', async () => {
    serveAll([], [RENT]);
    await openSpends();
    await user().press(await screen.findByTestId(`upcoming-bill-${RENT.id}`));
    await waitFor(() => expect(screen).toHavePathname('/bills'));
  });

  it('no bills: asks for rent, EMIs and bills, with Add a bill', async () => {
    serveAll([], []);
    await openSpends();
    expect(await screen.findByText('Add rent, EMIs and bills to get reminders')).toBeOnTheScreen();
    await user().press(screen.getByTestId('upcoming-bills-add'));
    await waitFor(() => expect(screen).toHavePathname('/bills/new'));
  });
});

describe('goal deposit row on P-AddSheet (PRD §6.7)', () => {
  it('Add money to a goal → pick the goal → P-Deposit', async () => {
    serveAll([PHONE, EF], []);
    await openSpends();
    await screen.findByTestId('spends-goal-card');
    await user().press(screen.getByTestId('add-button'));
    await user().press(await screen.findByTestId('add-goal'));
    const picker = await screen.findByTestId('goal-picker');
    const rows = within(picker).getAllByTestId(/^goal-pick-/);
    expect(rows.map((r) => r.props.testID)).toEqual([
      `goal-pick-${EF.id}`,
      `goal-pick-${PHONE.id}`,
    ]);
    await user().press(within(picker).getByTestId(`goal-pick-${PHONE.id}`));
    await waitFor(() => expect(screen).toHavePathname(`/goals/${PHONE.id}/deposit`));
  });

  it('offline: the row says Needs internet and is disabled', async () => {
    serve({ 'GET /tracker/summary': 'network', 'GET /goals': 'network', 'GET /bills': 'network' });
    outbox.saveSnapshot('tracker', SUMMARY);
    outbox.saveSnapshot('goals', [PHONE]);
    await openSpends();
    await screen.findByTestId('spends-goal-card');
    await user().press(screen.getByTestId('add-button'));
    const row = await screen.findByTestId('add-goal');
    expect(row).toBeDisabled();
    expect(within(row).getByText('Needs internet')).toBeOnTheScreen();
  });

  it('no active goal: no goal row', async () => {
    serveAll([], []);
    await openSpends();
    await screen.findByTestId('spends-set-goal');
    await user().press(screen.getByTestId('add-button'));
    await screen.findByTestId('add-spend');
    expect(screen.queryByTestId('add-goal')).toBeNull();
  });
});
