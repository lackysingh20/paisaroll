/** The entry events for P-Spends, P-AddSheet, P-Entry and P-Balance (events.md §4.4). */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { ACTION_TOAST_MS } from '@paisaroll/ui';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';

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

let outbox: Outbox;
let track: jest.SpyInstance;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const sent = (event: string) =>
  track.mock.calls.filter(([name]) => name === event).map(([, props]) => (props ?? {}) as unknown);

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  resetToastForTests();
  track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'test-refresh',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  track.mockRestore();
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

function lunch() {
  return outbox.createEntry({
    type: 'expense',
    amountPaise: 25_000,
    category: 'food',
    note: 'Lunch',
    entryDate: '2026-12-08',
    source: 'manual',
  });
}

describe('entry_added', () => {
  it('a spend saved online: banded amount, never the amount or the note', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    await renderRouter(APP, { initialUrl: '/entry/new?type=expense' });
    await user().type(await screen.findByTestId('entry-amount'), '250');
    await user().type(screen.getByTestId('entry-note'), 'Auto home');
    await user().press(screen.getByRole('radio', { name: 'Travel' }));
    await user().press(screen.getByTestId('entry-save'));
    await waitFor(() => expect(sent('entry_added')).toHaveLength(1));
    expect(sent('entry_added')[0]).toEqual({
      type: 'spend',
      category: 'travel',
      source: 'manual',
      amount_band: '100_499',
      offline: false,
      backdated: false,
    });
  });

  it('offline: carries offline true', async () => {
    serve({ 'GET /tracker/summary': 'network' });
    outbox.saveSnapshot('tracker', SUMMARY);
    await renderRouter(APP, { initialUrl: '/entry/new?type=income' });
    await user().type(await screen.findByTestId('entry-amount'), '5000');
    await user().press(screen.getByRole('radio', { name: 'Gift' }));
    await user().press(screen.getByTestId('entry-save'));
    await waitFor(() => expect(sent('entry_added')).toHaveLength(1));
    expect(sent('entry_added')[0]).toMatchObject({
      type: 'income',
      amount_band: '5k_9k',
      offline: true,
    });
  });

  it('"No spend today" sends no_spend_marked and an entry_added of type no_spend', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    await renderRouter(APP, { initialUrl: '/spends' });
    await user().press(await screen.findByTestId('add-button'));
    await user().press(await screen.findByTestId('add-noSpend'));
    expect(sent('no_spend_marked')).toEqual([{}]);
    expect(sent('entry_added')).toEqual([
      {
        type: 'no_spend',
        category: null,
        source: 'manual',
        offline: false,
        backdated: false,
      },
    ]);
  });
});

describe('entry_edited and entry_deleted', () => {
  it('an edit lists the fields changed', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    const e = lunch();
    await renderRouter(APP, { initialUrl: `/entry/${e.id}` });
    await user().clear(await screen.findByTestId('entry-amount'));
    await user().type(screen.getByTestId('entry-amount'), '350');
    await user().press(screen.getByTestId('entry-save'));
    await waitFor(() => expect(sent('entry_edited')).toHaveLength(1));
    expect(sent('entry_edited')[0]).toEqual({ fields: ['amount'], category_changed: false });
    expect(sent('entry_added')).toEqual([]);
  });

  it('a delete sends the type and how old the entry is', async () => {
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    const e = lunch();
    await renderRouter(APP, { initialUrl: `/entry/${e.id}` });
    await user().press(await screen.findByTestId('entry-delete'));
    await screen.findByTestId('toast-action');
    await act(async () => jest.advanceTimersByTime(ACTION_TOAST_MS));
    await waitFor(() =>
      expect(sent('entry_deleted')).toEqual([{ type: 'spend', age_days: '1_6' }]),
    );
  });
});

describe('balance events', () => {
  it('the outdated card sends balance_outdated_shown once', async () => {
    serve({
      'GET /tracker/summary': { status: 200, body: { ...SUMMARY, outdated: 'stale' } },
    });
    await renderRouter(APP, { initialUrl: '/spends' });
    await screen.findByTestId('card-outdated');
    await waitFor(() => expect(sent('balance_outdated_shown')).toEqual([{ reason: 'eight_days' }]));
  });

  it('a saved balance sends balance_updated with whether it was outdated', async () => {
    const outdated = { ...SUMMARY, outdated: 'salary_not_credited' as const };
    outbox.saveSnapshot('tracker', outdated);
    serve({
      'GET /tracker/summary': { status: 200, body: outdated },
      'PUT /tracker/balance': { status: 200, body: SUMMARY },
    });
    await renderRouter(APP, { initialUrl: '/balance' });
    await user().type(await screen.findByTestId('balance-amount'), '15000');
    await user().press(screen.getByTestId('balance-save'));
    await waitFor(() =>
      expect(sent('balance_updated')).toEqual([{ was_outdated: true, source: 'manual' }]),
    );
  });
});

describe('cycle_viewed', () => {
  it('is sent when a past cycle opens', async () => {
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /cycles/2026-11-01/entries': { status: 200, body: { entries: [], nextCursor: null } },
    });
    await renderRouter(APP, { initialUrl: '/entries?cycle=2026-11-01' });
    await waitFor(() => expect(sent('cycle_viewed')).toEqual([{}]));
  });
});
