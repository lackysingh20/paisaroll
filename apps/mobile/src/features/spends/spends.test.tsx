import { ACTION_TOAST_MS, haptic } from '@paisaroll/ui';
import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';

import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type LocalEntry,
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
jest.mock('@paisaroll/ui', () => ({ ...jest.requireActual('@paisaroll/ui'), haptic: jest.fn() }));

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
  (haptic as jest.Mock).mockClear();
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

describe('P-Spends', () => {
  it('shows left until salary, ₹ a day and the stats, amounts read as words', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    const card = await openSpends();
    expect(within(card).getByText('₹9,000')).toBeOnTheScreen();
    expect(within(card).getByLabelText('nine thousand rupees')).toBeOnTheScreen();
    expect(within(card).getByText(/a day · 22 days to salary/)).toBeOnTheScreen();
    expect(within(card).getByText('Updated 2 hours ago')).toBeOnTheScreen();
    expect(within(card).getByText('Lifestyle left')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Salary cycle 1 to 31 December. Change cycle' }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'No spends yet' })).toBeOnTheScreen();
  });

  it('says what to do when tracking is not set up yet', async () => {
    serve({
      'GET /tracker/summary': {
        status: 404,
        body: { error: { code: 'tracker_not_set_up', message: 'Set up first' } },
      },
    });
    await renderRouter(APP, { initialUrl: '/spends' });
    expect(await screen.findByTestId('card-not-set-up')).toBeOnTheScreen();
    expect(screen.queryByTestId('add-button')).toBeNull();
  });

  it('day 1 of the tracker: Salary · Next salary · Spent (PRD §6.2 money card variants)', async () => {
    const profile = (trackingSince: string) => ({
      salaryDay: 1,
      nextSalaryDay: null,
      balance: { amountPaise: 2_000_000, updatedAt: SUMMARY.balanceUpdatedAt },
      trackingSince,
      setUpAt: SUMMARY.balanceUpdatedAt,
      salaryPaise: 5_000_000,
    });
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /tracker/profile': { status: 200, body: profile('2026-12-10') },
    });
    await renderRouter(APP, { initialUrl: '/spends' });
    const card = await screen.findByTestId('card-balance');
    expect(await within(card).findByText('Salary')).toBeOnTheScreen();
    expect(within(card).getByText('₹50,000')).toBeOnTheScreen();
    expect(within(card).getByText('Next salary')).toBeOnTheScreen();
    expect(within(card).getByText(/1 Jan/)).toBeOnTheScreen();
    expect(within(card).getByText('Spent')).toBeOnTheScreen();
    expect(within(card).queryByText('Income')).toBeNull();
    expect(within(card).queryByText('Lifestyle left')).toBeNull();
  });

  it('after day 1 the card shows Income · Spent · Lifestyle left again', async () => {
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /tracker/profile': {
        status: 200,
        body: {
          salaryDay: 1,
          nextSalaryDay: null,
          balance: { amountPaise: 2_000_000, updatedAt: SUMMARY.balanceUpdatedAt },
          trackingSince: '2026-12-09',
          setUpAt: SUMMARY.balanceUpdatedAt,
          salaryPaise: 5_000_000,
        },
      },
    });
    await renderRouter(APP, { initialUrl: '/spends' });
    const card = await screen.findByTestId('card-balance');
    expect(within(card).getByText('Income')).toBeOnTheScreen();
    expect(within(card).queryByText('Next salary')).toBeNull();
  });

  it('not set up: Set up opens P-Setup from P-Spends (screens.md P-Spends; PRD §6.19)', async () => {
    serve({
      'GET /tracker/summary': {
        status: 404,
        body: { error: { code: 'tracker_not_set_up', message: 'Set up first' } },
      },
    });
    await renderRouter(APP, { initialUrl: '/spends' });
    const card = await screen.findByTestId('card-not-set-up');
    expect(within(card).getByText('Set up your money to start tracking.')).toBeOnTheScreen();
    await user().press(within(card).getByRole('button', { name: 'Set up' }));
    await waitFor(() => expect(screen).toHavePathname('/setup'));
  });

  it('shows the outdated card (I07) instead of ₹ a day', async () => {
    serve({
      'GET /tracker/summary': {
        status: 200,
        body: { ...SUMMARY, outdated: 'salary_not_credited' },
      },
    });
    await renderRouter(APP, { initialUrl: '/spends' });
    const card = await screen.findByTestId('card-outdated');
    expect(within(card).getByText(/didn’t add your salary/)).toBeOnTheScreen();
    expect(within(card).queryByText(/a day/)).toBeNull();
    // Its button has an ID for end-to-end flows (journeys J8 step 4).
    await user().press(within(card).getByTestId('card-outdated-update'));
    await waitFor(() => expect(screen).toHavePathname('/balance'));
  });

  it('offline with a saved copy: shows it with the offline note; online-only rows say Needs internet', async () => {
    serve({ 'GET /tracker/summary': 'network' });
    outbox.saveSnapshot('tracker', SUMMARY);
    const card = await openSpends();
    expect(within(card).getByText('You’re offline. Showing what we had saved.')).toBeOnTheScreen();
    await user().press(screen.getByTestId('add-button'));
    const balanceRow = await screen.findByTestId('add-balance');
    expect(balanceRow).toBeDisabled();
    expect(within(balanceRow).getByText('Needs internet')).toBeOnTheScreen();
  });

  it('offline with nothing saved: says so, with Try again', async () => {
    serve({ 'GET /tracker/summary': 'network' });
    await renderRouter(APP, { initialUrl: '/spends' });
    expect(await screen.findByText('You’re offline. Showing what we had saved.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  });
});

describe('adding a spend (PRD §6.8, §6.19 AC2)', () => {
  it('saves offline: toast, light haptic, "Waiting to sync", and ₹ a day updates at once', async () => {
    serve({ 'GET /tracker/summary': 'network' });
    outbox.saveSnapshot('tracker', SUMMARY);
    await openSpends();

    await user().press(screen.getByTestId('add-button'));
    await user().press(await screen.findByTestId('add-spend'));
    expect(await screen.findByRole('header', { name: 'Add a spend' })).toBeOnTheScreen();

    await user().type(screen.getByTestId('entry-amount'), '250');
    await user().type(screen.getByTestId('entry-note'), 'Lunch');
    // "Lunch" is a Food keyword (categories §9.1), so Food is picked.
    expect(screen.getByRole('radio', { name: 'Food' })).toBeChecked();
    const started = Date.now();
    await user().press(screen.getByTestId('entry-save'));

    expect(await screen.findByTestId('card-balance')).toBeOnTheScreen();
    expect(Date.now() - started).toBeLessThan(400);
    expect(haptic).toHaveBeenCalledWith('spendSaved');
    expect(screen.getByTestId('toast')).toHaveTextContent('Saved. Waiting to sync');
    expect(screen.getByText('₹8,750')).toBeOnTheScreen();
    const row = screen.getByTestId(/^entry-/);
    expect(row).toHaveAccessibleName(
      'Lunch, Food, 11:30 am, two hundred fifty rupees spent. Saved on this phone, waiting to sync',
    );
    expect(within(row).getByText('Waiting to sync')).toBeOnTheScreen();
  });

  it('online: the toast says the amount, read in words', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    await openSpends();
    await user().press(screen.getByTestId('add-button'));
    await user().press(await screen.findByTestId('add-spend'));
    await user().type(await screen.findByTestId('entry-amount'), '250');
    await user().press(screen.getByRole('radio', { name: 'Travel' }));
    await user().press(screen.getByTestId('entry-save'));
    const toast = await screen.findByTestId('toast');
    expect(toast).toHaveTextContent('Saved ₹250');
    expect(toast).toHaveAccessibleName('Saved two hundred fifty rupees');
  });

  it('needs an amount and a category, and says what to do', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    await renderRouter(APP, { initialUrl: '/entry/new?type=expense' });
    await user().press(await screen.findByTestId('entry-save'));
    expect(screen.getByText('Enter an amount')).toBeOnTheScreen();
    expect(screen.getByText('Pick a category')).toBeOnTheScreen();
    expect(haptic).toHaveBeenCalledWith('error');
    await user().type(screen.getByTestId('entry-amount'), '20000000');
    expect(screen.getByText('Enter up to ₹10,00,000')).toBeOnTheScreen();
    expect(outbox.listEntries({ from: '2026-01-01', to: '2027-12-31' })).toHaveLength(0);
  });

  it('offers the 5 most-used categories first, then More for all 11', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    for (const category of ['rent', 'rent', 'fun'] as const)
      outbox.createEntry({
        type: 'expense',
        amountPaise: 100,
        category,
        entryDate: '2026-12-09',
        source: 'manual',
      });
    await renderRouter(APP, { initialUrl: '/entry/new?type=expense' });
    const radios = await screen.findAllByRole('radio');
    expect(radios).toHaveLength(5);
    ['Rent', 'Fun', 'Food', 'Eating out', 'Travel'].forEach((name, i) =>
      expect(radios[i]).toHaveAccessibleName(name),
    );
    await user().press(screen.getByRole('button', { name: 'More' }));
    expect(screen.getAllByRole('radio')).toHaveLength(11);
  });

  it('dates: today by default, back to the cycle start, never the future', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    await renderRouter(APP, { initialUrl: '/entry/new?type=expense' });
    await user().press(await screen.findByTestId('entry-date'));
    const sheet = await screen.findByTestId('date-sheet');
    const days = within(sheet).getAllByRole('radio');
    expect(days).toHaveLength(10);
    expect(days[0]).toHaveAccessibleName('Today');
    expect(days[0]).toBeChecked();
    expect(days[1]).toHaveAccessibleName('Yesterday');
    expect(days.at(-1)).toHaveAccessibleName('Tuesday 1 December');
  });

  it('adds income with its source', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    await renderRouter(APP, { initialUrl: '/entry/new?type=income' });
    expect(await screen.findByRole('header', { name: 'Add income' })).toBeOnTheScreen();
    await user().type(screen.getByTestId('entry-amount'), '1000');
    await user().press(screen.getByTestId('entry-save'));
    expect(screen.getByText('Pick where it came from')).toBeOnTheScreen();
    await user().press(screen.getByRole('radio', { name: 'Bonus' }));
    await user().press(screen.getByTestId('entry-save'));
    await waitFor(() =>
      expect(outbox.listEntries({ from: '2026-12-01', to: '2026-12-31' })[0]).toMatchObject({
        type: 'income',
        incomeKind: 'bonus',
        amountPaise: 100_000,
        source: 'manual',
      }),
    );
  });
});

// components.md §12 (PROPOSED; PRD §6.8 is silent).
describe('preselected category', () => {
  function history() {
    for (const category of ['rent', 'rent', 'fun'] as const)
      outbox.createEntry({
        type: 'expense',
        amountPaise: 100,
        category,
        entryDate: '2026-12-09',
        source: 'manual',
      });
  }

  it('picks the most-used category until a word matches, and goes back when it stops', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    history();
    await renderRouter(APP, { initialUrl: '/entry/new?type=expense' });
    expect(await screen.findByRole('radio', { name: 'Rent' })).toBeChecked();
    await user().type(screen.getByTestId('entry-note'), 'Swiggy');
    expect(screen.getByRole('radio', { name: 'Eating out' })).toBeChecked();
    await user().clear(screen.getByTestId('entry-note'));
    expect(screen.getByRole('radio', { name: 'Rent' })).toBeChecked();
    await user().type(screen.getByTestId('entry-amount'), '120');
    await user().press(screen.getByTestId('entry-save'));
    await waitFor(() =>
      expect(outbox.listEntries({ from: '2026-12-10', to: '2026-12-10' })[0]).toMatchObject({
        category: 'rent',
        amountPaise: 12_000,
      }),
    );
  });

  it('keeps the user’s own pick when a word matches later', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    history();
    await renderRouter(APP, { initialUrl: '/entry/new?type=expense' });
    await user().press(await screen.findByRole('radio', { name: 'Fun' }));
    await user().type(screen.getByTestId('entry-note'), 'Swiggy');
    expect(screen.getByRole('radio', { name: 'Fun' })).toBeChecked();
  });

  it('never preselects for a refund', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    history();
    await renderRouter(APP, { initialUrl: '/entry/new?type=income' });
    await user().press(await screen.findByRole('radio', { name: 'Refund' }));
    expect(screen.getByRole('radio', { name: 'Rent' })).not.toBeChecked();
  });
});

describe('sync states (offline-sync §6)', () => {
  function rejected(): LocalEntry {
    const e = outbox.createEntry({
      type: 'expense',
      amountPaise: 30_000,
      category: 'fun',
      note: 'Movie',
      entryDate: '2026-12-08',
      source: 'manual',
    });
    // What WS3's sync does with a `rejected` result.
    Object.assign(e, { syncState: 'rejected', rejectCode: 'cycle_closed' });
    return e;
  }

  it('shows a rejected entry with why, Fix and Delete; never drops it', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    const e = rejected();
    await openSpends();
    const row = screen.getByTestId(`entry-${e.id}`);
    expect(row).toHaveAccessibleName(/Not saved\. That month is closed\./);
    expect(
      screen.getByText('That month is closed. Change the date or delete this entry.'),
    ).toBeOnTheScreen();
    // A rejected spend isn't in the server's totals, so it isn't taken off locally either.
    expect(screen.getByText('₹9,000')).toBeOnTheScreen();

    await user().press(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Deleted ₹300')).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(ACTION_TOAST_MS));
    await waitFor(() => expect(outbox.getEntry(e.id)).toBeUndefined());
  });

  it('Fix opens the entry to change it', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    const e = rejected();
    await openSpends();
    await user().press(screen.getByRole('button', { name: 'Fix' }));
    expect(await screen.findByRole('header', { name: 'Edit spend' })).toBeOnTheScreen();
    expect(screen).toHavePathname(`/entry/${e.id}`);
    await user().clear(screen.getByTestId('entry-amount'));
    await user().type(screen.getByTestId('entry-amount'), '350');
    await user().press(screen.getByTestId('entry-save'));
    await waitFor(() =>
      expect(outbox.getEntry(e.id)).toMatchObject({ amountPaise: 35_000, syncState: 'pending' }),
    );
  });
});

describe('No spend today (CL 33)', () => {
  it('is offered only while today has no entries, and marks the day', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    await openSpends();
    await user().press(screen.getByTestId('add-button'));
    await user().press(await screen.findByTestId('add-noSpend'));
    expect(outbox.isNoSpendMarked('2026-12-10')).toBe(true);
    expect(await screen.findByTestId('toast')).toHaveTextContent('Marked as a no-spend day');

    await user().press(screen.getByTestId('add-button'));
    expect(await screen.findByTestId('add-spend')).toBeOnTheScreen();
    expect(screen.queryByTestId('add-noSpend')).toBeNull();
  });
});

describe('test IDs for end-to-end flows (testing.md §2.4)', () => {
  it('a row waiting to sync shows waiting-to-sync', async () => {
    serve({ 'GET /tracker/summary': 'network' });
    outbox.saveSnapshot('tracker', SUMMARY);
    await openSpends();
    await user().press(screen.getByTestId('add-button'));
    await user().press(await screen.findByTestId('add-spend'));
    await user().type(await screen.findByTestId('entry-amount'), '250');
    await user().press(screen.getByRole('radio', { name: 'Travel' }));
    await user().press(screen.getByTestId('entry-save'));
    expect(await screen.findByTestId('waiting-to-sync')).toBeOnTheScreen();
  });
});

describe('P-Spends not-set-up test ID (e2e prd-gap 11, lane B C2)', () => {
  it('names the card’s Set up button, which opens P-Setup', async () => {
    serve({
      'GET /tracker/summary': {
        status: 404,
        body: { error: { code: 'tracker_not_set_up', message: 'Set up first' } },
      },
    });
    await renderRouter(APP, { initialUrl: '/spends' });
    await user().press(await screen.findByTestId('card-set-up'));
    await waitFor(() => expect(screen).toHavePathname('/setup'));
  });
});
