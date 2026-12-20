/**
 * WS3 "shell requests": Spends uses the shared `@paisaroll/ui` pieces (the app-wide ToastHost and
 * the keypad AmountInput), and the last bills list is kept on the phone (`bills` snapshot) so
 * P-Bills and the Spends bills block still show after an offline restart.
 */
import { screen, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import type { Bill } from '@/features/bills/model/bills';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';

import { showCaughtUp } from './caught-up';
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

const RENT: Bill = {
  id: '0193a1b2-0000-7000-8000-000000000001',
  name: 'Rent',
  amountPaise: 150_000,
  dueDay: 20,
  repeatsMonthly: true,
  category: 'bills',
  remind: true,
  source: 'manual',
  nextDueDate: '2026-12-20',
  current: { dueDate: '2026-12-20', status: 'unpaid', settledOn: null },
};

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

describe('shared ui pieces', () => {
  it('the caught-up toast shows in the app-wide ToastHost', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    await renderRouter(APP, { initialUrl: '/spends' });
    await screen.findByTestId('card-balance');
    showCaughtUp(2);
    const host = await screen.findByTestId('toast-host');
    expect(within(host).getByTestId('toast')).toHaveTextContent('All caught up. 2 spends synced.');
  });

  it('P-Entry and P-Balance use the keypad AmountInput', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    const first = await renderRouter(APP, { initialUrl: '/entry/new?type=expense' });
    expect(await screen.findByTestId('entry-amount-box')).toBeOnTheScreen();
    await first.unmount();
    await renderRouter(APP, { initialUrl: '/balance' });
    expect(await screen.findByTestId('balance-amount-box')).toBeOnTheScreen();
  });
});

describe('bills kept on the phone (bills snapshot)', () => {
  it('a fetched list is saved as the bills snapshot', async () => {
    serve({ 'GET /bills': { status: 200, body: { bills: [RENT] } } });
    await renderRouter(APP, { initialUrl: '/bills' });
    await screen.findByTestId(`bill-row-${RENT.id}`);
    await waitFor(() => expect(outbox.snapshot('bills')?.value).toEqual([RENT]));
  });

  it('after a restart offline, P-Bills and the Spends bills block show the saved list', async () => {
    outbox.saveSnapshot('tracker', SUMMARY);
    outbox.saveSnapshot('bills', [RENT]);
    serve({ 'GET /tracker/summary': 'network', 'GET /goals': 'network', 'GET /bills': 'network' });

    const first = await renderRouter(APP, { initialUrl: '/bills' });
    expect(await screen.findByTestId(`bill-row-${RENT.id}`)).toBeOnTheScreen();
    expect(screen.getByText('You’re offline. Showing what we had saved.')).toBeOnTheScreen();
    await first.unmount();

    await renderRouter(APP, { initialUrl: '/spends' });
    const block = await screen.findByTestId('upcoming-bills');
    expect(within(block).getByText('Rent')).toBeOnTheScreen();
  });
});
