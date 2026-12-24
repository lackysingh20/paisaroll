/**
 * P-Goals and P-Bills load a page at a time (contract listGoals, listBills): the next one as the
 * member scrolls, with the loading and Try again states of screens.md. What needs the whole list
 * (a goal or a bill opened by its id) reads every page.
 */
import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { forgetMemory, resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';

import type { Bill } from './bills/model/bills';
import type { Goal } from './goals/model/goals';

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
const id = (n: number) => `0193a1b2-0000-7000-8000-${String(n).padStart(12, '0')}`;

const goal = (n: number): Goal => ({
  id: id(n),
  kind: 'custom',
  tile: 'new_phone',
  name: `Phone ${n}`,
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
});
const bill = (n: number): Bill => ({
  id: id(n),
  name: `Wifi ${n}`,
  category: 'bills',
  amountPaise: 150_000,
  dueDay: 10 + n,
  repeatsMonthly: true,
  remind: true,
  source: 'manual',
  nextDueDate: `2026-12-${10 + n}`,
  current: { dueDate: `2026-12-${10 + n}`, status: 'unpaid', settledOn: null },
});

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
  resetMemoryCacheForTests();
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

interface List {
  path: '/goals' | '/bills';
  title: string;
  row: string;
  body: (from: number, to: number) => object;
  offline: string;
  /** A screen that opens one of them by its id, and what it shows. */
  one: { url: string; shows: () => Promise<unknown> };
}
const upTo = <T,>(from: number, to: number, make: (n: number) => T) =>
  Array.from({ length: to - from + 1 }, (_, i) => make(from + i));

const LISTS: List[] = [
  {
    path: '/goals',
    title: 'Goals',
    row: 'goal-',
    body: (from, to) => ({ goals: upTo(from, to, goal) }),
    offline: 'You’re offline. Connect to the internet to see your goals.',
    one: {
      url: `/goals/${id(6)}`,
      shows: () => screen.findByRole('header', { name: 'Phone 6' }),
    },
  },
  {
    path: '/bills',
    title: 'Bills & EMIs',
    row: 'bill-row-',
    body: (from, to) => ({ bills: upTo(from, to, bill) }),
    offline: 'You’re offline. Connect to the internet to see your bills.',
    one: { url: `/bills/${id(6)}`, shows: () => screen.findByDisplayValue('Wifi 6') },
  },
];

describe.each(LISTS)('$path a page at a time', ({ path, title, row, body, offline, one }) => {
  let asked: (string | null)[];
  let answers: Record<string, Handler>;

  beforeEach(() => {
    asked = [];
    answers = {
      first: () => json(200, { ...body(1, 2), nextCursor: 'c2' }),
      c2: () => json(200, { ...body(3, 4), nextCursor: 'c4' }),
      c4: () => json(200, { ...body(5, 6), nextCursor: null }),
    };
    serve({
      [`GET ${path}`]: (req) => {
        const cursor = new URL(req.url).searchParams.get('cursor');
        asked.push(cursor);
        return answers[cursor ?? 'first']!(req);
      },
    });
  });

  const heading = () => screen.getByRole('header', { name: title });
  const scrollTo = (y: number) =>
    fireEvent.scroll(heading(), {
      nativeEvent: {
        contentOffset: { x: 0, y },
        contentSize: { width: 400, height: 4000 },
        layoutMeasurement: { width: 400, height: 800 },
      },
    });
  const rowOf = (n: number) => `${row}${id(n)}`;
  const shown = () =>
    screen.getAllByTestId(new RegExp(`^${row}0193.*\\d$`)).map((r) => r.props.testID as string);
  const rows = (to: number) => upTo(1, to, rowOf);
  const open = async () => {
    const tree = await renderRouter(APP, { initialUrl: path });
    await screen.findByTestId(rowOf(1));
    asked = asked.slice(0, 1);
    return tree;
  };

  it('asks for the next page near the end, not before, and stops after the last', async () => {
    await open();
    await scrollTo(1000);
    expect(asked).toEqual([null]);
    await scrollTo(3100);
    await screen.findByTestId(rowOf(4));
    expect(shown()).toEqual(rows(4));
    await scrollTo(3100);
    await screen.findByTestId(rowOf(6));
    expect(shown()).toEqual(rows(6));
    await scrollTo(3200);
    expect(asked).toEqual([null, 'c2', 'c4']);
  });

  it('asks without a scroll when the page is shorter than the screen', async () => {
    await open();
    let list = heading();
    while (list.type !== 'RCTScrollView') list = list.parent!;
    await fireEvent(list, 'layout', { nativeEvent: { layout: { width: 400, height: 800 } } });
    await fireEvent(list, 'contentSizeChange', 400, 500);
    expect(await screen.findByTestId(rowOf(4))).toBeOnTheScreen();
  });

  it('shows the skeleton while a page loads, and asks for it once', async () => {
    let answer!: (r: Response) => void;
    answers.c2 = () => new Promise((resolve) => (answer = resolve));
    await open();
    await scrollTo(3100);
    await scrollTo(3150);
    expect(await screen.findByTestId(`${path.slice(1)}-more-loading`)).toBeOnTheScreen();
    expect(asked).toEqual([null, 'c2']);
    await act(async () => answer(json(200, { ...body(3, 4), nextCursor: null })));
    await screen.findByTestId(rowOf(4));
    await waitFor(() => expect(screen.queryByTestId(`${path.slice(1)}-more-loading`)).toBeNull());
  });

  it.each([
    ['offline', () => 'network' as const, offline],
    [
      'a server error',
      () => json(500, { error: { code: 'internal', message: 'x', requestId: 'r' } }),
      'Something went wrong on our side. Try again in a moment.',
    ],
  ])('%s: keeps the rows, says so, and only Try again asks again', async (_, fail, words) => {
    const good = answers.c2!;
    answers.c2 = fail;
    await open();
    await scrollTo(3100);
    expect(await screen.findByText(words)).toBeOnTheScreen();
    expect(shown()).toEqual(rows(2));
    await scrollTo(3200);
    expect(asked).toEqual([null, 'c2']);
    answers.c2 = good;
    await user().press(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByTestId(rowOf(4));
    expect(screen.queryByText(words)).toBeNull();
  });

  it('coming back keeps the rows already read, up to date', async () => {
    await open();
    await scrollTo(3100);
    await screen.findByTestId(rowOf(4));
    await act(async () => router.push('/you/licences'));
    asked = [];
    // The first of them has gone meanwhile.
    answers.first = () => json(200, { ...body(2, 2), nextCursor: 'c2' });
    await act(async () => router.back());
    // As many rows as before, so one page further.
    await waitFor(() => expect(shown()).toEqual(rows(6).slice(1)));
    expect(asked.slice(0, 3)).toEqual([null, 'c2', 'c4']);
  });

  it('offline later, shows every row that was read', async () => {
    const tree = await open();
    await scrollTo(3100);
    await screen.findByTestId(rowOf(4));
    await tree.unmount();
    // Read again, one page only: the saved copy still holds the second.
    const again = await open();
    await again.unmount();
    answers.first = () => 'network';
    await open();
    await waitFor(() => expect(shown()).toEqual(rows(4)));
    await scrollTo(3100);
    expect(asked).toEqual([null]);
  });

  it('a page that comes after the session ended is not kept for the next user', async () => {
    let answer!: (r: Response) => void;
    answers.c2 = () => new Promise((resolve) => (answer = resolve));
    const saved = () => outbox.snapshot<object[]>(path === '/goals' ? 'goals' : 'bills')?.value;
    await open();
    await scrollTo(3100);
    forgetMemory();
    await act(async () => answer(json(200, { ...body(3, 4), nextCursor: null })));
    await act(async () => jest.advanceTimersByTimeAsync(100));
    expect(saved()).toHaveLength(2);
  });

  it('one on a later page opens by its id', async () => {
    await renderRouter(APP, { initialUrl: one.url });
    expect(await one.shows()).toBeOnTheScreen();
  });
});

it('P-Bills asks about EMIs only once every bill has been read (PRD §6.16)', async () => {
  const LINE = 'You told us you pay EMIs. Add them for reminders.';
  serve({
    'GET /bills': (req) =>
      new URL(req.url).searchParams.get('cursor')
        ? json(200, { bills: [bill(2)], nextCursor: null })
        : json(200, { bills: [bill(1)], nextCursor: 'c1' }),
    'GET /profile/financial': () =>
      json(200, {
        version: 1,
        answers: { expenses: { emis: { status: 'known', value: 500_000 } } },
      }),
  });
  await renderRouter(APP, { initialUrl: '/bills' });
  await screen.findByTestId(`bill-row-${id(1)}`);
  await act(async () => jest.advanceTimersByTimeAsync(100));
  expect(screen.queryByText(LINE)).toBeNull();
  await fireEvent.scroll(screen.getByRole('header', { name: 'Bills & EMIs' }), {
    nativeEvent: {
      contentOffset: { x: 0, y: 3100 },
      contentSize: { width: 400, height: 4000 },
      layoutMeasurement: { width: 400, height: 800 },
    },
  });
  expect(await screen.findByText(LINE)).toBeOnTheScreen();
});
