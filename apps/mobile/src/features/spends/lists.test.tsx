import { screen, userEvent, waitFor } from '@testing-library/react-native';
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

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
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
  outdated: 'stale',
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

type Handler = (req: Request) => Response | Promise<Response> | 'network';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function serve(routes: Record<string, Handler>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const handler = routes[`${req.method} ${new URL(req.url).pathname}`];
    const res = handler ? await handler(req) : new Response(null, { status: 404 });
    if (res === 'network') throw new TransportError('network');
    return res;
  });
}

let outbox: Outbox;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

describe('P-EntryList (PRD §6.11)', () => {
  beforeEach(() => {
    outbox.createEntry({
      type: 'expense',
      amountPaise: 25_000,
      category: 'food',
      note: 'Lunch',
      entryDate: '2026-12-10',
      source: 'manual',
    });
    outbox.createEntry({
      type: 'expense',
      amountPaise: 8_000,
      category: 'travel',
      note: 'Auto',
      entryDate: '2026-12-09',
      source: 'manual',
    });
    outbox.createEntry({
      type: 'income',
      amountPaise: 100_000,
      incomeKind: 'gift',
      entryDate: '2026-11-28',
      source: 'manual',
    });
    serve({ 'GET /tracker/summary': () => json(200, SUMMARY) });
  });

  it('groups this cycle by day, newest first, and filters by type', async () => {
    await renderRouter(APP, { initialUrl: '/entries' });
    const headings = await screen.findAllByRole('header');
    expect(headings.map((h) => h.props.children)).toEqual(['All entries', 'Today', 'Yesterday']);
    await user().press(screen.getByRole('radio', { name: 'Income' }));
    expect(screen.getByText('No spends here this cycle.')).toBeOnTheScreen();
  });

  it('a day from Day by day shows only that day (P-DayMap → P-EntryList)', async () => {
    await renderRouter(APP, { initialUrl: '/entries?day=2026-12-09' });
    expect(await screen.findByText('Auto')).toBeOnTheScreen();
    expect(screen.queryByText('Lunch')).toBeNull();
  });

  it('a bucket shows only its spends, by the user’s category map (PRD §6.11; IN2)', async () => {
    serve({
      'GET /tracker/summary': () => json(200, SUMMARY),
      // Travel moved to Lifestyle: Daily needs keeps food only.
      'GET /categories/map': () =>
        json(200, {
          categories: [
            { category: 'food', bucket: 'daily_needs' },
            { category: 'travel', bucket: 'lifestyle' },
          ],
        }),
    });
    await renderRouter(APP, { initialUrl: '/entries?bucket=daily_needs' });
    expect(await screen.findByText('Lunch')).toBeOnTheScreen();
    expect(screen.getAllByRole('header')[0]).toHaveTextContent('Daily needs');
    expect(screen.queryByText('Auto')).toBeNull();
    // Income is in no bucket.
    expect(screen.queryByText(/gift/i)).toBeNull();
  });

  it('opens an entry to edit', async () => {
    await renderRouter(APP, { initialUrl: '/entries' });
    await user().press(await screen.findByText('Lunch'));
    expect(await screen.findByRole('header', { name: 'Edit spend' })).toBeOnTheScreen();
  });

  it('a closed cycle comes from the server and is read-only', async () => {
    serve({
      'GET /tracker/summary': () => json(200, SUMMARY),
      'GET /cycles/2026-11-01/entries': () =>
        json(200, {
          entries: [
            {
              id: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
              version: 1,
              changeSeq: 4,
              deleted: false,
              type: 'expense',
              amountPaise: 50_000,
              category: 'shopping',
              incomeKind: null,
              note: 'Shoes',
              entryDate: '2026-11-20',
              source: 'manual',
              occurredAt: '2026-11-20T10:00:00+05:30',
              goalId: null,
              billId: null,
            },
          ],
          nextCursor: null,
        }),
    });
    await renderRouter(APP, { initialUrl: '/entries?cycle=2026-11-01' });
    expect(await screen.findByText('Shoes')).toBeOnTheScreen();
    expect(
      screen.getByText('This cycle has closed. You can look, but not change it.'),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Shoes/ })).toBeNull();
  });

  it('an investment is listed and read in words, but is neither a spend nor income', async () => {
    outbox.createEntry({
      type: 'investment',
      amountPaise: 100_000,
      note: 'SIP',
      entryDate: '2026-12-10',
      source: 'manual',
    });
    await renderRouter(APP, { initialUrl: '/entries' });
    expect(
      await screen.findByLabelText(/^SIP, Investment, .*one thousand rupees invested/),
    ).toBeOnTheScreen();
    await user().press(screen.getByRole('radio', { name: 'Spends' }));
    expect(screen.queryByText('SIP')).toBeNull();
    expect(screen.getByText('Lunch')).toBeOnTheScreen();
    await user().press(screen.getByRole('radio', { name: 'Income' }));
    expect(screen.queryByText('SIP')).toBeNull();
  });

  it('the Investments chip shows only investments (conflict-log 107 C9)', async () => {
    outbox.createEntry({
      type: 'investment',
      amountPaise: 100_000,
      note: 'SIP',
      entryDate: '2026-12-10',
      source: 'manual',
    });
    await renderRouter(APP, { initialUrl: '/entries' });
    await screen.findByText('SIP');
    await user().press(screen.getByRole('radio', { name: 'Investments' }));
    expect(screen.getByText('SIP')).toBeOnTheScreen();
    expect(screen.queryByText('Lunch')).toBeNull();
  });

  it('a closed cycle lists its investments, read in words', async () => {
    serve({
      'GET /tracker/summary': () => json(200, SUMMARY),
      'GET /cycles/2026-11-01/entries': () =>
        json(200, {
          entries: [
            {
              id: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e90',
              version: 1,
              changeSeq: 5,
              deleted: false,
              type: 'investment',
              amountPaise: 200_000,
              category: null,
              incomeKind: null,
              note: 'RD',
              entryDate: '2026-11-05',
              source: 'manual',
              occurredAt: '2026-11-05T10:00:00+05:30',
              goalId: null,
              billId: null,
            },
          ],
          nextCursor: null,
        }),
    });
    await renderRouter(APP, { initialUrl: '/entries?cycle=2026-11-01' });
    expect(
      await screen.findByLabelText(/^RD, Investment, .*two thousand rupees invested/),
    ).toBeOnTheScreen();
  });

  it('a closed cycle offline says it needs internet, with Try again', async () => {
    serve({
      'GET /tracker/summary': () => json(200, SUMMARY),
      'GET /cycles/2026-11-01/entries': () => 'network',
    });
    await renderRouter(APP, { initialUrl: '/entries?cycle=2026-11-01' });
    expect(
      await screen.findByText('You’re offline. Connect to the internet to see past cycles.'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  });
});

describe('P-CyclePicker (PRD §6.12)', () => {
  it('lists cycles newest first; a closed one opens read-only', async () => {
    serve({
      'GET /tracker/summary': () => json(200, SUMMARY),
      'GET /cycles': () =>
        json(200, {
          cycles: [
            {
              start: '2026-11-01',
              end: '2026-11-30',
              nextSalaryDate: '2026-12-01',
              status: 'closed',
              lateEntriesUntil: '2026-12-07',
            },
            SUMMARY.cycle,
          ],
        }),
      'GET /cycles/2026-11-01/entries': () => json(200, { entries: [], nextCursor: null }),
    });
    await renderRouter(APP, { initialUrl: '/cycles' });
    const rows = await screen.findAllByTestId(/^cycle-/);
    expect(rows[0]).toHaveAccessibleName('1 to 31 December, This cycle');
    expect(rows[1]).toHaveAccessibleName('1 to 30 November, Closed');
    await user().press(rows[1]!);
    await waitFor(() => expect(screen).toHavePathname('/entries'));
  });
});

// Conflict-log 107 C5: from Insights' "Past months", a closed cycle opens its monthly read.
describe('P-CyclePicker from Insights', () => {
  it('a closed cycle opens its monthly read; this cycle goes back', async () => {
    serve({
      'GET /cycles': () =>
        json(200, {
          cycles: [
            {
              start: '2026-11-01',
              end: '2026-11-30',
              nextSalaryDate: '2026-12-01',
              status: 'closed',
              lateEntriesUntil: '2026-12-07',
            },
            SUMMARY.cycle,
          ],
        }),
    });
    await renderRouter(APP, { initialUrl: '/cycles?from=insights' });
    const rows = await screen.findAllByTestId(/^cycle-/);
    await user().press(rows[1]!);
    await waitFor(() => expect(screen).toHavePathname('/monthly-read'));
    expect(screen).toHaveSearchParams({ cycle: '2026-11-01', from: 'insights' });
  });
});

describe('P-Balance (PRD §6.10)', () => {
  it('saves the balance and keeps the new summary for offline', async () => {
    const updated = { ...SUMMARY, outdated: null, balancePaise: 1_500_000 };
    // Like the server: once the balance is saved, the summary reads the new one (Home refetches it).
    let current = SUMMARY;
    serve({
      'GET /tracker/summary': () => json(200, current),
      'PUT /tracker/balance': async (req) => {
        expect(await req.json()).toEqual({ amountPaise: 1_500_000 });
        current = updated;
        return json(200, updated);
      },
    });
    await renderRouter(APP, { initialUrl: '/balance' });
    await user().type(await screen.findByTestId('balance-amount'), '15000');
    await user().press(screen.getByTestId('balance-save'));
    await waitFor(() => expect(outbox.snapshot('tracker')?.value).toEqual(updated));
  });

  it('offline: keeps the input and says it needs internet', async () => {
    serve({
      'GET /tracker/summary': () => json(200, SUMMARY),
      'PUT /tracker/balance': () => 'network',
    });
    await renderRouter(APP, { initialUrl: '/balance' });
    await user().type(await screen.findByTestId('balance-amount'), '15000');
    await user().press(screen.getByTestId('balance-save'));
    expect(
      await screen.findByText('You’re offline. Connect to the internet to update your balance.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('balance-amount')).toHaveDisplayValue('15,000');
  });

  it('allows ₹0 but not more than ₹50,00,000', async () => {
    const sent: unknown[] = [];
    serve({
      'GET /tracker/summary': () => json(200, SUMMARY),
      'PUT /tracker/balance': async (req) => {
        sent.push(await req.json());
        return json(200, SUMMARY);
      },
    });
    await renderRouter(APP, { initialUrl: '/balance' });
    await user().type(await screen.findByTestId('balance-amount'), '6000000');
    await user().press(screen.getByTestId('balance-save'));
    expect(screen.getByText('Enter up to ₹50,00,000')).toBeOnTheScreen();
    expect(sent).toEqual([]);

    await user().clear(screen.getByTestId('balance-amount'));
    await user().type(screen.getByTestId('balance-amount'), '0');
    await user().press(screen.getByTestId('balance-save'));
    await waitFor(() => expect(sent).toEqual([{ amountPaise: 0 }]));
  });
});
