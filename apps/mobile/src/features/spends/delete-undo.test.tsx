/**
 * Swipe to edit or delete, with Undo (interaction-pass.md SP1; CL 98, Q33), on the real outbox
 * store: what the phone would send is what's in the `outbox` table.
 */
import { act, fireEvent, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { ACTION_TOAST_MS, resetToastForTests } from '@paisaroll/ui';
import { renderRouter } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';
import * as ExpoSQLite from 'expo-sqlite';

import type { SqliteMock } from '../../../__mocks__/expo-sqlite';
import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { DB_KEY, entries, openUserDatabase, outbox as events, type LocalDb } from '@/core/db';
import type { LocalEntry, Outbox } from '@/core/outbox';
import { createOutboxStore } from '@/core/outbox/store';
import * as analytics from '@/core/telemetry/analytics';
import { resetEntriesOutboxForTests } from '@/features/spends/testing/memory-outbox';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const { testing } = ExpoSQLite as unknown as SqliteMock;
const APP = './src/app';
/** 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const HIDDEN = { includeHiddenElements: true };
const SUMMARY = {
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
  leftUntilSalaryPaise: 900_000,
  perDayPaise: 40_909,
  daysToSalary: 22,
  spentPaise: 0,
  incomePaise: 0,
  lifestyleLeftPaise: null,
  beyondRollPaise: 0,
};

let db: LocalDb;
let close: () => void;
let outbox: Outbox;
let lunch: LocalEntry;
let track: jest.SpyInstance;
let offline: boolean;

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
/** The deletes waiting to be sent. */
const deletes = () =>
  db
    .select()
    .from(events)
    .all()
    .filter((e) => e.op === 'entry.delete' && e.status === 'queued')
    .map((e) => e.entityId);
const row = () => screen.queryByTestId(`entry-${lunch.id}`);
const deletedEvents = () => track.mock.calls.filter(([name]) => name === 'entry_deleted');
const add = (note: string, amountPaise: number) =>
  outbox.createEntry({
    type: 'expense',
    amountPaise,
    category: 'food',
    note,
    entryDate: '2026-12-10',
    source: 'manual',
  });
/** Runs a row's screen-reader action. */
const action = (id: string, actionName: string) =>
  fireEvent(screen.getByTestId(`entry-${id}`), 'accessibilityAction', {
    nativeEvent: { actionName },
  });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  testing.reset();
  resetToastForTests();
  offline = false;
  await SecureStore.deleteItemAsync(DB_KEY);
  ({ db, close } = await openUserDatabase(USER));
  outbox = {
    ...createOutboxStore(db, { now: () => Date.now() }),
    wasReset: false,
    syncNow: () => undefined,
    prepareSignOut: async () => 0,
  };
  resetEntriesOutboxForTests(outbox);
  lunch = add('Lunch', 25_000);
  // The server has it, so deleting it has to be sent.
  db.update(events).set({ status: 'acked', attempts: 1, ackedAt: NOW }).run();
  db.update(entries).set({ serverVersion: 1, changeSeq: 1, syncState: 'synced' }).run();
  track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    if (offline) throw new TransportError('network');
    return new URL(req.url).pathname === '/tracker/summary'
      ? new Response(JSON.stringify(SUMMARY), { headers: { 'content-type': 'application/json' } })
      : new Response(null, { status: 404 });
  });
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: USER,
  });
});

afterEach(async () => {
  track.mockRestore();
  jest.useRealTimers();
  await createSecureTokenStore().clear();
  close();
});

describe.each(['/entries', '/spends'])('a row on %s', (url) => {
  beforeEach(async () => {
    await renderRouter(APP, { initialUrl: url });
    await screen.findByTestId(`entry-${lunch.id}`);
  });

  it('has Edit and Delete behind it, hidden from screen readers, which get them as actions', async () => {
    const actions = screen.getByTestId(`entry-${lunch.id}-actions`, HIDDEN);
    expect(within(actions).getByText('Edit', HIDDEN)).toBeTruthy();
    expect(within(actions).getByText('Delete', HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(`entry-${lunch.id}-actions`)).toBeNull();
    expect(row()).toHaveProp('accessibilityActions', [
      { name: 'edit', label: 'Edit' },
      { name: 'delete', label: 'Delete' },
    ]);
  });

  it('the Edit button opens the edit form', async () => {
    await act(async () => screen.getByTestId(`entry-${lunch.id}-edit`, HIDDEN).props.onClick());
    expect(screen).toHavePathname(`/entry/${lunch.id}`);
  });

  it('the Delete button removes the row at once and sends one delete when the toast closes', async () => {
    await act(async () => screen.getByTestId(`entry-${lunch.id}-delete`, HIDDEN).props.onClick());
    expect(row()).toBeNull();
    const toast = screen.getByTestId('toast');
    expect(within(toast).getByText('Deleted ₹250')).toBeOnTheScreen();
    expect(screen.getByLabelText('Deleted two hundred fifty rupees')).toBeOnTheScreen();
    expect(screen.queryByTestId('delete-sheet')).toBeNull();
    await wait(ACTION_TOAST_MS - 1);
    expect(deletes()).toEqual([]);
    expect(deletedEvents()).toEqual([]);
    await wait(1);
    expect(deletes()).toEqual([lunch.id]);
    expect(deletedEvents()).toEqual([['entry_deleted', { type: 'spend', age_days: '0' }]]);
    expect(row()).toBeNull();
  });

  it('screen-reader actions: Edit opens the form', async () => {
    await action(lunch.id, 'edit');
    expect(screen).toHavePathname(`/entry/${lunch.id}`);
  });

  it('screen-reader Delete, then Undo: the row is back and nothing is ever sent', async () => {
    await action(lunch.id, 'delete');
    expect(row()).toBeNull();
    await user().press(screen.getByRole('button', { name: 'Undo' }));
    expect(row()).toBeOnTheScreen();
    await wait(ACTION_TOAST_MS * 2);
    expect(deletes()).toEqual([]);
    expect(deletedEvents()).toEqual([]);
    expect(outbox.getEntry(lunch.id)).toMatchObject({ syncState: 'synced' });
  });
});

describe('deleting', () => {
  it('from the edit form: closes the form, no question, and Undo brings the row back', async () => {
    await renderRouter(APP, { initialUrl: '/entries' });
    await user().press(await screen.findByTestId(`entry-${lunch.id}`));
    await user().press(await screen.findByTestId('entry-delete'));
    expect(screen).toHavePathname('/entries');
    expect(row()).toBeNull();
    expect(deletes()).toEqual([]);
    await user().press(screen.getByTestId('toast-action'));
    expect(row()).toBeOnTheScreen();
    await wait(ACTION_TOAST_MS * 2);
    expect(deletes()).toEqual([]);
  });

  it('offline: queued once the toast closes, to be sent later', async () => {
    offline = true;
    outbox.saveSnapshot('tracker', SUMMARY);
    await renderRouter(APP, { initialUrl: '/entries' });
    await screen.findByTestId(`entry-${lunch.id}`);
    await action(lunch.id, 'delete');
    await wait(ACTION_TOAST_MS);
    expect(deletes()).toEqual([lunch.id]);
    expect(row()).toBeNull();
  });

  it('a second delete sends the first and can itself be undone', async () => {
    const auto = add('Auto', 8_000);
    db.update(events).set({ status: 'acked', attempts: 1, ackedAt: NOW }).run();
    db.update(entries).set({ serverVersion: 1, changeSeq: 1, syncState: 'synced' }).run();
    await renderRouter(APP, { initialUrl: '/entries' });
    await screen.findByTestId(`entry-${lunch.id}`);
    await action(lunch.id, 'delete');
    await action(auto.id, 'delete');
    expect(deletes()).toEqual([lunch.id]);
    await user().press(screen.getByTestId('toast-action'));
    await wait(ACTION_TOAST_MS * 2);
    expect(deletes()).toEqual([lunch.id]);
    expect(screen.getByTestId(`entry-${auto.id}`)).toBeOnTheScreen();
  });

  it('a spend not sent yet comes off the totals at once and goes back with Undo', async () => {
    const auto = add('Auto', 8_000);
    await renderRouter(APP, { initialUrl: '/spends' });
    const card = await screen.findByTestId('card-balance');
    await waitFor(() => expect(within(card).getByText('₹8,670')).toBeOnTheScreen());
    await action(auto.id, 'delete');
    expect(within(card).getByText('₹8,750')).toBeOnTheScreen();
    await user().press(screen.getByTestId('toast-action'));
    expect(within(card).getByText('₹8,670')).toBeOnTheScreen();
  });

  it('"No spend today" right after deleting today’s only spend sends the delete first', async () => {
    await renderRouter(APP, { initialUrl: '/spends' });
    await screen.findByTestId(`entry-${lunch.id}`);
    await action(lunch.id, 'delete');
    await user().press(screen.getByTestId('add-button'));
    await user().press(await screen.findByTestId('add-noSpend'));
    expect(deletes()).toEqual([lunch.id]);
    expect(outbox.isNoSpendMarked('2026-12-10')).toBe(true);
    expect(screen.queryByTestId('toast-action')).toBeNull();
  });

  it('a closed month’s rows have no swipe and no actions', async () => {
    const november = {
      entries: [{ ...lunch, entryDate: '2026-11-12', occurredAt: new Date(NOW).toISOString() }],
      nextCursor: null,
    };
    (platformFetch as jest.Mock).mockImplementation(async (req: Request) =>
      new URL(req.url).pathname === '/cycles/2026-11-01/entries'
        ? new Response(JSON.stringify(november), {
            headers: { 'content-type': 'application/json' },
          })
        : new Response(null, { status: 404 }),
    );
    await renderRouter(APP, { initialUrl: '/entries?cycle=2026-11-01' });
    expect(await screen.findByTestId(`entry-${lunch.id}`)).not.toHaveProp('accessibilityActions');
    expect(screen.queryByTestId(`entry-${lunch.id}-actions`, HIDDEN)).toBeNull();
  });
});
