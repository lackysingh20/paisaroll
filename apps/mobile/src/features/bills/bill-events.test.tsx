/** The skip and delete events for P-Bills and P-BillEdit (events.md §4.4). */
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';

import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';
import { resetMemoryCacheForTests } from '../spends/data/remote';
import { resetToastForTests } from '../spends/ui/Toast';
import type { Bill } from './model/bills';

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

const bill = (
  id: string,
  name: string,
  dueDate: string,
  extra: Partial<Bill> = {},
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
  ...extra,
});

const EMI = bill('3', 'Bike EMI', '2026-12-12', { category: 'emis', amountPaise: 357_100 });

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

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

let track: jest.SpyInstance;
const sent = (event: string) => track.mock.calls.filter(([e]) => e === event);

beforeEach(async () => {
  track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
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
  track.mockRestore();
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

const problem = () =>
  json(500, { error: { code: 'internal', message: 'Try again soon.', requestId: 'r' } });

describe('bill events (events.md §4.4)', () => {
  it('bill_skipped: once, when the skip is saved', async () => {
    let works = false;
    serve({
      'GET /bills': () => json(200, { bills: [EMI] }),
      [`POST /bills/${EMI.id}/skip`]: () =>
        works
          ? json(200, { ...EMI, current: { ...EMI.current, status: 'skipped', settledOn: null } })
          : problem(),
    });
    await renderRouter(APP, { initialUrl: '/bills' });
    const skip = await screen.findByRole('button', { name: 'Skip this month' });
    await user().press(skip);
    expect(await screen.findByText('Try again soon.')).toBeOnTheScreen();
    expect(sent('bill_skipped')).toEqual([]);

    works = true;
    await user().press(screen.getByRole('button', { name: 'Skip this month' }));
    expect(await screen.findAllByText('Skipped this month')).not.toHaveLength(0);
    expect(sent('bill_skipped')).toEqual([['bill_skipped']]);
    expect(sent('bill_deleted')).toEqual([]);
  });

  it('bill_deleted: once, when the delete is saved', async () => {
    let works = false;
    serve({
      'GET /bills': () => json(200, { bills: [EMI] }),
      [`DELETE /bills/${EMI.id}`]: () => (works ? new Response(null, { status: 204 }) : problem()),
    });
    await renderRouter(APP, { initialUrl: `/bills/${EMI.id}` });
    const remove = async () => {
      await user().press(await screen.findByRole('button', { name: 'Delete' }));
      await user().press(await screen.findByTestId('delete-bill-confirm'));
    };
    await remove();
    expect(await screen.findByText('Try again soon.')).toBeOnTheScreen();
    expect(sent('bill_deleted')).toEqual([]);

    works = true;
    await remove();
    await waitFor(() => expect(sent('bill_deleted')).toEqual([['bill_deleted']]));
    expect(sent('bill_skipped')).toEqual([]);
  });
});
