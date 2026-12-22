/** `recordedAt` and `clientTime` on a goal deposit: the server tells a background one by them. */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';

import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';
import { resetToastForTests } from '../spends/ui/Toast';
import type { Goal } from './model/goals';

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
const NOW = Date.UTC(2026, 11, 10, 6, 0);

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
type Handler = (req: Request) => Response | 'network' | Promise<Response | 'network'>;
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

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  resetMemoryCacheForTests();
  resetToastForTests();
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

type Sent = { key: string | null; recordedAt?: string; clientTime?: string };
let outbox: Outbox;
let sent: Sent[];
/** How a deposit fails, until cleared. */
let fault: 'network' | 'server' | null;

async function openDeposit(mode: 'deposit' | 'withdrawal') {
  sent = [];
  fault = null;
  serve({
    'GET /goals': () => json(200, { goals: [PHONE] }),
    [`POST /goals/${PHONE.id}/deposits`]: async (req) => {
      sent.push({ key: req.headers.get('idempotency-key'), ...((await req.json()) as object) });
      if (fault === 'network') return 'network';
      if (fault === 'server')
        return json(500, { error: { code: 'internal_error', message: FAILED, requestId: 'r' } });
      return json(201, {
        deposit: { id: 'd', amountPaise: 50_000, depositDate: '2026-12-10', createdAt: '' },
        goal: PHONE,
        milestonesCrossed: [],
        coinsAwarded: 0,
        levelChange: null,
      });
    },
  });
  await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}/deposit?mode=${mode}` });
  await user().type(await screen.findByTestId('deposit-amount'), '500');
}
const save = () => user().press(screen.getByTestId('deposit-save'));
const at = (iso: string | undefined) => Date.parse(iso!);
const FAILED = 'Something went wrong.';

describe('P-Deposit: the times a deposit carries (api.md rule 8; conflict-log 95)', () => {
  it('online: saved and sent at about the same time, by the phone’s clock', async () => {
    await openDeposit('deposit');
    const before = Date.now();
    await save();
    await waitFor(() => expect(sent).toHaveLength(1));
    const { recordedAt, clientTime } = sent[0]!;
    expect(at(recordedAt)).toBeGreaterThanOrEqual(before);
    expect(at(clientTime)).toBeGreaterThanOrEqual(at(recordedAt));
    expect(at(clientTime) - at(recordedAt)).toBeLessThan(1_000);
  });

  it('offline: queued with the time and key of its first try (conflict-log 103)', async () => {
    await openDeposit('deposit');
    fault = 'network';
    await save();
    await waitFor(() => expect(outbox.queuedDeposits()).toHaveLength(1));
    expect(outbox.queuedDeposits()[0]).toMatchObject({
      id: sent[0]!.key,
      recordedAt: at(sent[0]!.recordedAt),
    });
  });

  it('server error, then sent 10 minutes later: keeps its first recordedAt, with a new clientTime', async () => {
    await openDeposit('deposit');
    fault = 'server';
    await save();
    expect(await screen.findByText(FAILED)).toBeOnTheScreen();
    await act(async () => jest.setSystemTime(Date.now() + 10 * 60_000));
    fault = null;
    await save();
    await waitFor(() => expect(sent).toHaveLength(2));
    const [first, second] = sent as [Sent, Sent];
    expect(second.key).toBe(first.key);
    expect(first.recordedAt).toBeDefined();
    expect(second.recordedAt).toBe(first.recordedAt);
    expect(at(second.clientTime) - at(second.recordedAt)).toBeGreaterThanOrEqual(10 * 60_000);
  });

  it('server error, then the amount changed: a new deposit, recorded when it was saved', async () => {
    await openDeposit('deposit');
    fault = 'server';
    await save();
    expect(await screen.findByText(FAILED)).toBeOnTheScreen();
    await act(async () => jest.setSystemTime(Date.now() + 10 * 60_000));
    fault = null;
    await user().type(screen.getByTestId('deposit-amount'), '0');
    await save();
    await waitFor(() => expect(sent).toHaveLength(2));
    const [first, second] = sent as [Sent, Sent];
    expect(second.key).not.toBe(first.key);
    expect(at(second.recordedAt) - at(first.recordedAt)).toBeGreaterThanOrEqual(10 * 60_000);
  });
});
