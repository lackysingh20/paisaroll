/**
 * P-CyclePicker's cycles and P-Privacy's statements load a page at a time (contract listCycles,
 * listStatements): the next one as the member scrolls, with the loading and Try again states of
 * screens.md. Home's statement card needs to know of every statement, so it reads every page.
 */
import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore, type components } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';

import type { StatementRecord } from './you/data/account';

type Cycle = components['schemas']['Cycle'];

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

/** Newest first: 1 is this cycle, 2 the one before it. */
const start = (n: number) => `2026-${String(13 - n).padStart(2, '0')}-01`;
const cycle = (n: number): Cycle => ({
  start: start(n),
  end: `2026-${String(13 - n).padStart(2, '0')}-28`,
  nextSalaryDate: n === 1 ? '2027-01-01' : start(n - 1),
  status: n === 1 ? 'open' : 'closed',
  lateEntriesUntil: null,
});
const statement = (n: number): StatementRecord => ({
  id: id(n),
  bank: 'HDFC',
  uploadedAt: '2026-12-10T12:00:00+05:30',
  period: null,
  status: 'applied',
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
  /** The request, and the screen that shows it. */
  get: string;
  url: string;
  title: string;
  more: string;
  rowOf: (n: number) => string;
  rows: RegExp;
  body: (from: number, to: number) => object;
  offline: string;
}
const upTo = <T,>(from: number, to: number, make: (n: number) => T) =>
  Array.from({ length: to - from + 1 }, (_, i) => make(from + i));

const LISTS: List[] = [
  {
    get: '/cycles',
    url: '/cycles',
    title: 'Salary cycles',
    more: 'cycles-more',
    rowOf: (n) => `cycle-${start(n)}`,
    rows: /^cycle-2026/,
    body: (from, to) => ({ cycles: upTo(from, to, cycle) }),
    offline: 'You’re offline. Connect to the internet to see past cycles.',
  },
  {
    get: '/statements',
    url: '/you/privacy',
    title: 'Statements you shared',
    more: 'privacy-statements-more',
    rowOf: (n) => `privacy-statement-${id(n)}`,
    rows: /^privacy-statement-0193/,
    body: (from, to) => ({ statements: upTo(from, to, statement) }),
    offline: 'You’re offline. Connect to the internet to see this.',
  },
];

describe.each(LISTS)('$get a page at a time', (list) => {
  const { get, url, title, more, rowOf, body, offline } = list;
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
      'GET /consents': () => json(200, { consents: [] }),
      [`GET ${get}`]: (req) => {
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
  const shown = () => screen.getAllByTestId(list.rows).map((r) => r.props.testID as string);
  const rows = (to: number) => upTo(1, to, rowOf);
  const open = async () => {
    const tree = await renderRouter(APP, { initialUrl: url });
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
    await fireEvent(heading(), 'layout', {
      nativeEvent: { layout: { width: 400, height: 800 } },
    });
    await fireEvent(heading(), 'contentSizeChange', 400, 500);
    expect(await screen.findByTestId(rowOf(4))).toBeOnTheScreen();
  });

  it('shows the skeleton while a page loads, and asks for it once', async () => {
    let answer!: (r: Response) => void;
    answers.c2 = () => new Promise((resolve) => (answer = resolve));
    await open();
    await scrollTo(3100);
    await scrollTo(3150);
    expect(await screen.findByTestId(`${more}-loading`)).toBeOnTheScreen();
    expect(asked).toEqual([null, 'c2']);
    await act(async () => answer(json(200, { ...body(3, 4), nextCursor: null })));
    await screen.findByTestId(rowOf(4));
    await waitFor(() => expect(screen.queryByTestId(`${more}-loading`)).toBeNull());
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
});

const scrollToEnd = () =>
  fireEvent.scroll(screen.getByRole('header', { name: 'Statements you shared' }), {
    nativeEvent: {
      contentOffset: { x: 0, y: 3100 },
      contentSize: { width: 400, height: 4000 },
      layoutMeasurement: { width: 400, height: 800 },
    },
  });

it('a statement deleted on the second page stays in its place, with the rest', async () => {
  serve({
    'GET /consents': () => json(200, { consents: [] }),
    'GET /statements': (req) =>
      new URL(req.url).searchParams.get('cursor')
        ? json(200, { statements: [statement(2), statement(3)], nextCursor: null })
        : json(200, { statements: [statement(1)], nextCursor: 'c1' }),
    [`DELETE /statements/${id(2)}/data`]: () => new Response(null, { status: 204 }),
  });
  await renderRouter(APP, { initialUrl: '/you/privacy' });
  await screen.findByTestId(`privacy-statement-${id(1)}`);
  await scrollToEnd();
  await user().press(await screen.findByTestId(`privacy-statement-delete-${id(2)}`));
  await user().press(await screen.findByTestId('privacy-statement-delete-confirm'));
  await waitFor(() => expect(screen.queryByTestId(`privacy-statement-delete-${id(2)}`)).toBeNull());
  expect(screen.getByTestId(`privacy-statement-${id(2)}`)).toBeOnTheScreen();
  expect(screen.getByTestId(`privacy-statement-${id(3)}`)).toBeOnTheScreen();
});
