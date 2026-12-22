import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { ACTION_TOAST_MS } from '@paisaroll/ui';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';

import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';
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

const APP = './src/app';
/** 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);

// PRD §6.19 AC1, as the server sends it.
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
  balanceUpdatedAt: new Date(NOW - 2 * 3_600_000).toISOString(),
  outdated: null,
  billsDuePaise: 500_000,
  setAsidePaise: 600_000,
  leftUntilSalaryPaise: 900_000,
  perDayPaise: 40_909,
  daysToSalary: 22,
  spentPaise: 0,
  incomePaise: 0,
  lifestyleLeftPaise: 300_000,
  beyondRollPaise: 0,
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

async function signIn() {
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'test-refresh',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
}

let outbox: Outbox;

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  resetToastForTests();
  await signIn();
});

afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

async function openSpends() {
  await renderRouter(APP, { initialUrl: '/spends' });
  return screen.findByTestId('card-balance');
}

const all = () => outbox.listEntries({ from: '2026-01-01', to: '2027-12-31' });

// categories.md §8.4, PRD §6.7–§6.8 (both PROPOSED).
describe('investment entries', () => {
  it('Spends adds an investment: amount, what it was and date, no category', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    await openSpends();
    await user().press(screen.getByTestId('add-button'));
    await user().press(await screen.findByTestId('add-investment'));
    expect(await screen.findByRole('header', { name: 'Add an investment' })).toBeOnTheScreen();
    expect(screen.queryByText('Category')).toBeNull();
    await user().type(screen.getByTestId('entry-amount'), '1000');
    await user().type(screen.getByTestId('entry-note'), 'SIP');
    await user().press(screen.getByTestId('entry-save'));
    await waitFor(() =>
      expect(all()).toEqual([
        expect.objectContaining({
          type: 'investment',
          amountPaise: 100_000,
          category: null,
          note: 'SIP',
          source: 'manual',
        }),
      ]),
    );
    expect(await screen.findByTestId('toast')).toHaveTextContent('Saved ₹1,000');
  });

  it('shows in Recent as invested, opens to edit, and deletes', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    const e = outbox.createEntry({
      type: 'investment',
      amountPaise: 100_000,
      note: 'SIP',
      entryDate: '2026-12-10',
      source: 'manual',
    });
    await openSpends();
    const row = screen.getByTestId(`entry-${e.id}`);
    expect(row).toHaveAccessibleName(
      'SIP, Investment, 11:30 am, one thousand rupees invested. Saved on this phone, waiting to sync',
    );
    await user().press(row);
    expect(await screen.findByRole('header', { name: 'Edit investment' })).toBeOnTheScreen();
    await user().press(screen.getByTestId('entry-delete'));
    expect(await screen.findByText('Deleted ₹1,000')).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(ACTION_TOAST_MS));
    await waitFor(() => expect(outbox.getEntry(e.id)).toBeUndefined());
  });
});

// categories.md §8.3, PRD §6.8 (PROPOSED).
describe('refund: "Which category was this for?"', () => {
  it('asks only for a refund, needs an answer, and saves the category', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    await renderRouter(APP, { initialUrl: '/entry/new?type=income' });
    await user().type(await screen.findByTestId('entry-amount'), '1500');
    expect(screen.queryByText('Which category was this for?')).toBeNull();
    await user().press(screen.getByRole('radio', { name: 'Refund' }));
    expect(screen.getByText('Which category was this for?')).toBeOnTheScreen();
    await user().press(screen.getByTestId('entry-save'));
    expect(screen.getByText('Pick the category it came back to')).toBeOnTheScreen();
    expect(all()).toHaveLength(0);
    await user().press(screen.getByRole('radio', { name: 'Shopping' }));
    await user().press(screen.getByTestId('entry-save'));
    await waitFor(() =>
      expect(all()).toEqual([
        expect.objectContaining({
          type: 'income',
          incomeKind: 'refund',
          category: 'shopping',
          amountPaise: 150_000,
        }),
      ]),
    );
  });

  it('drops the category when the source changes from Refund', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    await renderRouter(APP, { initialUrl: '/entry/new?type=income' });
    await user().type(await screen.findByTestId('entry-amount'), '1500');
    await user().press(screen.getByRole('radio', { name: 'Refund' }));
    await user().press(screen.getByRole('radio', { name: 'Shopping' }));
    await user().press(screen.getByRole('radio', { name: 'Bonus' }));
    expect(screen.queryByText('Which category was this for?')).toBeNull();
    await user().press(screen.getByTestId('entry-save'));
    await waitFor(() =>
      expect(all()).toEqual([expect.objectContaining({ incomeKind: 'bonus', category: null })]),
    );
  });

  it('opens a saved refund with its category picked, and saves a new one', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    const e = outbox.createEntry({
      type: 'income',
      incomeKind: 'refund',
      category: 'shopping',
      amountPaise: 150_000,
      entryDate: '2026-12-10',
      source: 'manual',
    });
    await renderRouter(APP, { initialUrl: `/entry/${e.id}` });
    expect(await screen.findByRole('radio', { name: 'Shopping' })).toBeChecked();
    await user().press(screen.getByRole('radio', { name: 'Travel' }));
    await user().press(screen.getByTestId('entry-save'));
    await waitFor(() => expect(outbox.getEntry(e.id)).toMatchObject({ category: 'travel' }));
  });
});
