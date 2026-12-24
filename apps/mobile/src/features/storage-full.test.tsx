/**
 * Saving with the phone's storage full: the screen says it wasn't saved, keeps what was typed, and
 * the same tap saves it once there is room. Nothing counts as saved until it is.
 */
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { haptic, resetToastForTests } from '@paisaroll/ui';
import { renderRouter } from 'expo-router/testing-library';

import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { track } from '@/core/telemetry/analytics';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';

import { homeRoutes, NOW, serve, signIn, signOut } from './home/testing/signed-in-home';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/telemetry/analytics', () => ({
  ...jest.requireActual('@/core/telemetry/analytics'),
  track: jest.fn(),
}));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('@paisaroll/ui', () => ({ ...jest.requireActual('@paisaroll/ui'), haptic: jest.fn() }));

const APP = './src/app';
const TODAY = '2026-12-10';
const NOT_SAVED = 'We couldn’t save that. Please try again.';
const GOAL = '0193a1b2-0000-7000-8000-000000000001';

let outbox: Outbox;
/** While true, every write fails as SQLite's does. */
let full: boolean;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const all = () => outbox.listEntries({ from: '2026-11-01', to: '2026-12-31' });
const tracked = () => (track as jest.Mock).mock.calls.map(([name]) => name);

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetToastForTests();
  (track as jest.Mock).mockClear();
  (haptic as jest.Mock).mockClear();
  full = true;
  const memory = createMemoryOutbox({ now: () => Date.now() });
  const write =
    <A extends unknown[], R>(save: (...args: A) => R) =>
    (...args: A): R => {
      if (full) throw new Error('database or disk is full');
      return save(...args);
    };
  outbox = {
    ...memory,
    createEntry: write(memory.createEntry),
    createEntries: write(memory.createEntries),
    updateEntry: write(memory.updateEntry),
    markNoSpend: write(memory.markNoSpend),
    queueDeposit: write(memory.queueDeposit),
  };
  resetEntriesOutboxForTests(outbox);
  await signIn();
  serve(homeRoutes());
});
afterEach(async () => {
  jest.useRealTimers();
  await signOut();
});

it('a new spend: says so, keeps the form, and saves once there is room', async () => {
  await renderRouter(APP, { initialUrl: '/entry/new?type=expense' });
  await user().type(await screen.findByTestId('entry-amount'), '250');
  await user().type(screen.getByTestId('entry-note'), 'Lunch');
  await user().press(screen.getByTestId('entry-save'));

  expect(await screen.findByText(NOT_SAVED)).toBeOnTheScreen();
  expect(screen.getByTestId('entry-note')).toHaveDisplayValue('Lunch');
  expect(haptic).toHaveBeenLastCalledWith('error');
  expect(tracked()).not.toContain('entry_added');
  expect(all()).toEqual([]);

  full = false;
  await user().press(screen.getByTestId('entry-save'));
  await waitFor(() => expect(all()).toHaveLength(1));
  expect(all()[0]).toMatchObject({ amountPaise: 25_000, note: 'Lunch' });
});

it('an edit: says so, and the entry stays as it was', async () => {
  full = false;
  const { id } = outbox.createEntry({
    type: 'expense',
    amountPaise: 25_000,
    category: 'food',
    entryDate: TODAY,
    source: 'manual',
  });
  full = true;
  await renderRouter(APP, { initialUrl: `/entry/${id}` });
  await user().type(await screen.findByTestId('entry-note'), 'Lunch');
  await user().press(screen.getByTestId('entry-save'));
  expect(await screen.findByText(NOT_SAVED)).toBeOnTheScreen();
  expect(outbox.getEntry(id)).toMatchObject({ note: null });
  expect(tracked()).not.toContain('entry_edited');
});

it('several from one message: none is saved, and the next try saves each once', async () => {
  await renderRouter(APP, { initialUrl: '/voice?text=Lunch%20250%2C%20auto%2080' });
  await user().press(await screen.findByRole('button', { name: 'Save 2 spends' }));
  expect(await screen.findByText(NOT_SAVED)).toBeOnTheScreen();
  expect(all()).toEqual([]);
  expect(tracked()).not.toContain('entry_added');

  full = false;
  await user().press(screen.getByRole('button', { name: 'Save 2 spends' }));
  await waitFor(() => expect(all()).toHaveLength(2));
});

it('"No spend today" on Home: says so, and the chip stays for another try', async () => {
  await renderRouter(APP, { initialUrl: '/' });
  await user().press(await screen.findByTestId('home-no-spend'));
  expect(await screen.findByText(NOT_SAVED)).toBeOnTheScreen();
  expect(screen.getByTestId('home-no-spend')).toBeOnTheScreen();
  expect(tracked()).not.toContain('no_spend_marked');
});

it.each([
  ['the add sheet’s link', '/add'],
  ['P-Spends', '/spends'],
])('"No spend today" from %s: says so', async (_, url) => {
  await renderRouter(APP, { initialUrl: url });
  if (url === '/spends') await user().press(await screen.findByTestId('add-button'));
  await user().press(await screen.findByTestId('add-noSpend'));
  expect(await screen.findByText(NOT_SAVED)).toBeOnTheScreen();
  expect(outbox.isNoSpendMarked(TODAY)).toBe(false);
});

it('a deposit made offline: says so, and keeps the amount', async () => {
  const goal = {
    ...{ id: GOAL, kind: 'custom', tile: 'new_phone', name: 'New phone', status: 'active' },
    ...{ targetPaise: 1_500_000, savedPaise: 600_000, openingPaise: 0, targetDate: '2027-03-10' },
    ...{ etaMonths: null, monthlyTargetPaise: 150_000, dailyTargetPaise: 5_000 },
    ...{ milestonesReached: [25], createdAt: '2026-11-01T10:00:00+05:30', achievedAt: null },
  };
  outbox.saveSnapshot('goals', [goal]);
  (platformFetch as jest.Mock).mockRejectedValue(new TransportError('network'));
  await renderRouter(APP, { initialUrl: `/goals/${GOAL}/deposit?mode=deposit` });
  await user().type(await screen.findByTestId('deposit-amount'), '500');
  await user().press(screen.getByTestId('deposit-save'));
  expect(await screen.findByText(NOT_SAVED)).toBeOnTheScreen();
  expect(outbox.queuedDeposits()).toEqual([]);

  full = false;
  await waitFor(() => expect(screen.getByTestId('deposit-save')).toBeEnabled());
  await user().press(screen.getByTestId('deposit-save'));
  await waitFor(() => expect(outbox.queuedDeposits()).toHaveLength(1));
});
