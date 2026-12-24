/**
 * P-EntryList with a heavy month (docs/qa/load-and-performance.md): only the rows near the screen are
 * mounted, and one save doesn't draw every row again.
 */
import { act, screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import type { Outbox } from '@/core/outbox';

import { createMemoryOutbox, resetEntriesOutboxForTests } from './testing/memory-outbox';

let mockDrawn = 0;
jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./testing/memory-outbox')>('./testing/memory-outbox')
    .mockOutboxProvider(),
);
jest.mock('@paisaroll/ui', () => {
  const ui = jest.requireActual<typeof import('@paisaroll/ui')>('@paisaroll/ui');
  return {
    ...ui,
    EntryRow: (props: Parameters<typeof ui.EntryRow>[0]) => {
      mockDrawn += 1;
      return ui.EntryRow(props);
    },
  };
});

/** 30 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 30, 6, 0);
const ROWS = 250;
/** The first 12 and what a few batches add; well under a month's rows. */
const MOST = 60;

let outbox: Outbox;
const spend = (note: string, entryDate: string) =>
  outbox.createEntry({
    type: 'expense',
    amountPaise: 10_000,
    category: 'food',
    note,
    entryDate,
    source: 'manual',
  });
const row = (i: number) => ({
  id: `0193a1b2-7c1a-7b3e-9f00-${String(i).padStart(12, '0')}`,
  version: 1,
  changeSeq: i,
  deleted: false,
  type: 'expense',
  amountPaise: 10_000,
  category: 'food',
  incomeKind: null,
  note: `n${i}`,
  entryDate: `2026-11-${String(30 - (i % 30)).padStart(2, '0')}`,
  source: 'manual',
  occurredAt: '2026-11-20T10:00:00+05:30',
  goalId: null,
  billId: null,
});

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const bodies: Record<string, unknown> = {
      '/tracker/summary': { cycle: { start: '2026-12-01' } },
      '/cycles/2026-11-01/entries': {
        entries: Array.from({ length: ROWS }, (_, i) => row(i)),
        nextCursor: null,
      },
    };
    const body = bodies[new URL(req.url).pathname];
    return new Response(JSON.stringify(body ?? null), {
      status: body ? 200 : 404,
      headers: { 'content-type': 'application/json' },
    });
  });
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
  mockDrawn = 0;
});

afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(1_000)));
const mounted = () => screen.queryAllByTestId(/^entry-[0-9a-f]{8}-/).length;

it('this cycle: mounts the rows near the screen, not all 250', async () => {
  for (let i = 0; i < ROWS; i++)
    spend(`n${i}`, `2026-12-${String(30 - (i % 30)).padStart(2, '0')}`);
  await renderRouter('./src/app', { initialUrl: '/entries' });
  await screen.findByText('n0');
  await settle();
  expect(mounted()).toBeGreaterThan(5);
  expect(mounted()).toBeLessThanOrEqual(MOST);

  mockDrawn = 0;
  await act(async () => void spend('Chai', '2026-12-30'));
  await settle();
  expect(screen.getByText('Chai')).toBeOnTheScreen();
  expect(mockDrawn).toBeLessThanOrEqual(MOST);

  // The filter stays where it is and starts a new list.
  await userEvent
    .setup({ advanceTimers: jest.advanceTimersByTime })
    .press(screen.getByRole('radio', { name: 'Income' }));
  expect(screen.getByText('No spends here this cycle.')).toBeOnTheScreen();
  expect(mounted()).toBe(0);
});

it('a past cycle: the same', async () => {
  await renderRouter('./src/app', { initialUrl: '/entries?cycle=2026-11-01' });
  await screen.findByText('n0');
  await settle();
  expect(mounted()).toBeGreaterThan(5);
  expect(mounted()).toBeLessThanOrEqual(MOST);
});

it('reads in order: the title, Back and the filters, then each day before its entries', async () => {
  for (let i = 0; i < ROWS; i++)
    spend(`n${i}`, `2026-12-${String(30 - (i % 30)).padStart(2, '0')}`);
  await renderRouter('./src/app', { initialUrl: '/entries' });
  await screen.findByText('n0');
  await settle();
  const read = screen
    .getAllByText(/^(All entries|Back|All|Spends|Income|Today|Yesterday|\w{3} \d+ \w{3}|n\d+)$/)
    .map((n) => String(n.props.children));
  expect(read.slice(0, 6)).toEqual(['All entries', 'Back', 'All', 'Spends', 'Income', 'Today']);
  // Today's 9 entries, the next day's heading, and so on: a heading is never read after its rows.
  const headings = read.flatMap((text, i) => (/^n\d+$/.test(text) ? [] : [i])).slice(5);
  expect(headings.length).toBeGreaterThan(1);
  for (const [i, at] of headings.entries()) {
    const rows = read.slice(at + 1, headings[i + 1]);
    expect(new Set(rows.map((n) => Number(n.slice(1)) % 30))).toEqual(
      new Set(rows.length ? [i] : []),
    );
  }
  expect(screen.getAllByRole('header')[0]).toHaveTextContent('All entries');
  expect(screen.getByRole('header', { name: 'Today' })).toBeOnTheScreen();
});
