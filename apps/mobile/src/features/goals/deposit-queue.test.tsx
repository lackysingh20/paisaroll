/** Deposits made offline (conflict-log 103), on the real outbox store and sync engine. */
import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { resetToastForTests } from '@paisaroll/ui';
import { renderRouter } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';
import * as ExpoSQLite from 'expo-sqlite';
import createClient from 'openapi-fetch';

import type { SqliteMock } from '../../../__mocks__/expo-sqlite';
import { createSecureTokenStore, type paths } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { DB_KEY, openUserDatabase } from '@/core/db';
import type { Outbox } from '@/core/outbox';
import { createOutboxStore } from '@/core/outbox/store';
import { createSyncEngine, type SyncEngine } from '@/core/outbox/sync';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import { resetEntriesOutboxForTests } from '@/features/spends/testing/memory-outbox';

import type { Goal, GoalDeposit } from './model/goals';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('@paisaroll/ui', () => ({ ...jest.requireActual('@paisaroll/ui'), haptic: jest.fn() }));

const { testing } = ExpoSQLite as unknown as SqliteMock;
const APP = './src/app';
/** 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';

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

let close: () => void;
let outbox: Outbox;
let engine: SyncEngine;
let online: boolean;
/** Set to refuse deposits with this code. */
let refuse: string | null;
let sent: { key: string; body: { recordedAt: string; clientTime: string } }[];
let deposits: Map<string, GoalDeposit>;

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const goal = (): Goal => ({
  ...PHONE,
  savedPaise: [...deposits.values()].reduce((sum, d) => sum + d.amountPaise, PHONE.savedPaise),
});

async function server(req: Request): Promise<Response> {
  if (!online) throw new TransportError('network');
  const route = `${req.method} ${new URL(req.url).pathname}`;
  switch (route) {
    case 'GET /goals':
      return reply(200, { goals: [goal()] });
    case 'GET /tracker/summary':
      return reply(200, SUMMARY);
    case 'GET /entries':
      return reply(200, { changes: [], nextCursor: 'c1:0', hasMore: false, syncEpoch: 1 });
    case `GET /goals/${PHONE.id}/deposits`:
      return reply(200, { deposits: [...deposits.values()].reverse() });
    case `POST /goals/${PHONE.id}/deposits`: {
      const key = req.headers.get('idempotency-key')!;
      const body = await req.json();
      sent.push({ key, body });
      if (refuse) return reply(409, { error: { code: refuse, message: 'No', requestId: 'r' } });
      const { amountPaise, depositDate } = body;
      deposits.set(key, { id: key, amountPaise, depositDate, createdAt: '' });
      return reply(201, {
        deposit: deposits.get(key),
        goal: goal(),
        milestonesCrossed: [],
        coinsAwarded: 0,
        levelChange: null,
      });
    }
    default:
      return new Response(null, { status: 404 });
  }
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const sync = () => act(async () => void (await engine.sync()));

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  testing.reset();
  resetToastForTests();
  resetMemoryCacheForTests();
  await SecureStore.deleteItemAsync(DB_KEY);
  const opened = await openUserDatabase(USER);
  close = opened.close;
  const store = createOutboxStore(opened.db, { now: () => Date.now() });
  outbox = {
    ...store,
    wasReset: false,
    syncNow: () => undefined,
    prepareSignOut: async () => 0,
  };
  engine = createSyncEngine({
    db: opened.db,
    api: createClient<paths>({ baseUrl: 'https://api.test', fetch: server }),
    store,
    deviceId: () => 'device',
    now: () => Date.now(), // renderRouter swaps the fake clock, so read it each time
  });
  resetEntriesOutboxForTests(outbox);
  outbox.saveSnapshot('goals', [PHONE]);
  outbox.saveSnapshot('tracker', SUMMARY);
  online = false;
  refuse = null;
  sent = [];
  deposits = new Map();
  (platformFetch as jest.Mock).mockImplementation(server);
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: USER,
  });
});

afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
  close();
});

const card = () => screen.getByTestId(`goal-${PHONE.id}`);
const WAITING = '+₹500 · Waiting to sync';

/** P-Goals offline → Add money → ₹500 → Save. */
async function saveOffline() {
  await renderRouter(APP, { initialUrl: '/goals' });
  await screen.findByText('You’re offline. Showing what we had saved.');
  await user().press(screen.getByTestId(`goal-add-${PHONE.id}`));
  await user().type(await screen.findByTestId('deposit-amount'), '500');
  await user().press(screen.getByTestId('deposit-save'));
  await waitFor(() => expect(screen).toHavePathname('/goals'));
}

describe('a deposit made offline', () => {
  it('is saved on the phone, and the goal shows it as pending at once', async () => {
    await saveOffline();
    expect(
      within(await screen.findByTestId('toast')).getByText('Saved. Waiting to sync'),
    ).toBeOnTheScreen();
    expect(within(card()).getByText(WAITING)).toBeOnTheScreen();
    expect(card()).toHaveAccessibleName(/five hundred rupees added, waiting to sync/);
    // The bar and the saved amount are the server's until it has the deposit.
    expect(within(card()).getByText('40%')).toBeOnTheScreen();
    expect(outbox.queuedDeposits()).toHaveLength(1);
  });

  it('syncs when the network is back: the pending line goes and the saved amount moves', async () => {
    await saveOffline();
    online = true;
    await act(async () => jest.setSystemTime(Date.now() + 10 * 60_000));
    await sync();
    await waitFor(() => expect(within(card()).queryByText(WAITING)).toBeNull());
    expect(within(card()).getByText('43%')).toBeOnTheScreen();
    expect(sent).toHaveLength(1);
    // Over 5 minutes apart: the server takes it as a background deposit (conflict-log 95).
    const { recordedAt, clientTime } = sent[0]!.body;
    expect(Date.parse(clientTime) - Date.parse(recordedAt)).toBeGreaterThan(5 * 60_000);
  });

  it('the answer to an online Save is lost: queued with the same key, so it counts once', async () => {
    online = true;
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}/deposit?mode=deposit` });
    await user().type(await screen.findByTestId('deposit-amount'), '500');
    (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
      await server(req);
      throw new TransportError('network');
    });
    await user().press(screen.getByTestId('deposit-save'));
    await waitFor(() => expect(outbox.queuedDeposits()).toHaveLength(1));
    await sync();
    expect(sent).toHaveLength(2);
    expect(sent[1]!.key).toBe(sent[0]!.key);
    expect(sent[1]!.body.recordedAt).toBe(sent[0]!.body.recordedAt);
    expect(deposits.size).toBe(1);
  });
});

describe('P-GoalDetail', () => {
  const queue = () =>
    outbox.queueDeposit({
      id: '0193a1b2-0000-4000-8000-000000000001',
      goalId: PHONE.id,
      amountPaise: 50_000,
      depositDate: '2026-12-10',
      recordedAt: NOW,
    });
  const row = () => screen.findByTestId('queued-deposit');

  it('offline: Add money works; taking money out still needs internet', async () => {
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}` });
    await screen.findByText('Needs internet');
    expect(screen.getByTestId('goal-take-out')).toBeDisabled();
    await user().press(screen.getByTestId('goal-add-money'));
    await waitFor(() => expect(screen).toHavePathname(`/goals/${PHONE.id}/deposit`));
  });

  it('lists the waiting deposit, then the synced one in its place', async () => {
    queue();
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}` });
    expect(within(await row()).getByText('+₹500')).toBeOnTheScreen();
    expect(within(await row()).getByText('Waiting to sync')).toBeOnTheScreen();
    expect(await row()).toHaveAccessibleName(
      'Added five hundred rupees, Today. Saved on this phone, waiting to sync',
    );
    online = true;
    await sync();
    await waitFor(() => expect(screen.queryByTestId('queued-deposit')).toBeNull());
    expect(await screen.findByLabelText('Added five hundred rupees, Today')).toBeOnTheScreen();
  });

  it('refused by the server: says why, and Remove clears it', async () => {
    queue();
    online = true;
    refuse = 'cycle_closed';
    await sync();
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}` });
    expect(within(await row()).getByText('Not added')).toBeOnTheScreen();
    expect(
      screen.getByText('That month is closed. Remove this and add it again with a new date.'),
    ).toBeOnTheScreen();
    await user().press(screen.getByTestId('queued-deposit-remove'));
    expect(screen.queryByTestId('queued-deposit')).toBeNull();
    expect(outbox.queuedDeposits()).toEqual([]);
  });

  it('a refused deposit shows on the goal’s card too', async () => {
    queue();
    online = true;
    refuse = 'goal_not_active';
    await sync();
    await renderRouter(APP, { initialUrl: '/goals' });
    expect(
      within(await screen.findByTestId(`goal-${PHONE.id}`)).getByText('₹500 · Not added'),
    ).toBeOnTheScreen();
  });
});

describe('P-Spends offline', () => {
  it('the goal card shows the pending deposit, and Add money works', async () => {
    outbox.queueDeposit({
      id: '0193a1b2-0000-4000-8000-000000000001',
      goalId: PHONE.id,
      amountPaise: 50_000,
      depositDate: '2026-12-10',
      recordedAt: NOW,
    });
    await renderRouter(APP, { initialUrl: '/spends' });
    expect(
      within(await screen.findByTestId('spends-goal-card')).getByText(WAITING),
    ).toBeOnTheScreen();
    await user().press(screen.getByTestId('spends-goal-add'));
    await waitFor(() => expect(screen).toHavePathname(`/goals/${PHONE.id}/deposit`));
  });

  it('“Add money to a goal” in the add sheet works', async () => {
    await renderRouter(APP, { initialUrl: '/spends' });
    await user().press(await screen.findByTestId('add-button'));
    await user().press(await screen.findByTestId('add-goal'));
    await user().press(await screen.findByTestId(`goal-pick-${PHONE.id}`));
    await waitFor(() => expect(screen).toHavePathname(`/goals/${PHONE.id}/deposit`));
  });
});
