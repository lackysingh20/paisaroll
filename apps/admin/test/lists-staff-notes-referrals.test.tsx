import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeApi, me, renderApp, USER_ID, userDetail } from './support';

/**
 * The three lists admin-api started to page last: staff, the notes on a privacy request, and a
 * member's referrals. Each follows `nextCursor` like every other list (lists.test.tsx).
 */
const at = '2026-12-05T04:30:00.000Z';
const uid = (n: number) => `0193a1b2-0000-7000-8000-${String(n).padStart(12, '0')}`;
const REQUEST = uid(900);

interface List {
  name: string;
  route: string;
  limit: number;
  row: (n: number) => object;
  /** What identifies row `n` on screen. */
  shows: (n: number) => RegExp;
  open: () => Promise<void>;
  rows: () => HTMLElement[];
  empty: string;
}

const tableRows = () => screen.getAllByRole('row').slice(1);
const LISTS: List[] = [
  {
    name: 'A-11 staff',
    route: 'GET /admin/staff',
    limit: 25,
    row: (n) => ({
      id: uid(n),
      email: `staff.${n}@paisaroll.com`,
      role: 'support',
      active: true,
      signedIn: true,
      createdAt: at,
      createdBy: 'admin@paisaroll.com',
    }),
    shows: (n) => new RegExp(`^staff\\.${n}@`),
    open: async () => void renderApp('/staff'),
    rows: tableRows,
    empty: 'No staff yet.',
  },
  {
    name: 'A-02 referrals',
    route: 'GET /admin/users/:id/referrals',
    limit: 25,
    row: (n) => ({
      id: uid(n),
      side: 'referrer',
      status: 'rewarded',
      flags: [],
      createdAt: new Date(Date.UTC(2026, 0, 1 + n, 6)).toISOString(),
    }),
    shows: (n) => {
      const day = new Date(Date.UTC(2026, 0, 1 + n));
      const month = day.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
      return new RegExp(`^${day.getUTCDate()} ${month}`);
    },
    open: async () => void renderApp(`/users/${USER_ID}?tab=referrals`),
    rows: tableRows,
    empty: 'No referrals.',
  },
  {
    name: 'A-05 notes on a request',
    route: 'GET /admin/privacy/requests/:id/notes',
    limit: 100,
    row: (n) => ({ id: uid(n), at, by: 'support@paisaroll.com', note: `Note ${n}` }),
    shows: (n) => new RegExp(`^Note ${n}$`),
    open: async () => {
      renderApp('/privacy-requests');
      fireEvent.click(await screen.findByRole('button', { name: /^Notes on/ }));
      await screen.findByRole('dialog');
    },
    rows: () => within(screen.getByRole('dialog')).getAllByRole('listitem'),
    empty: 'No notes yet.',
  },
];

/** An api holding `total` rows, paged by cursor as admin-api does. */
function serve(list: List, total: number, refuse: () => boolean = () => false) {
  const asked: URLSearchParams[] = [];
  fakeApi({
    'GET /admin/me': me('admin'),
    'GET /admin/users/:id': { status: 200, body: userDetail() },
    'GET /admin/privacy/requests': {
      status: 200,
      body: {
        items: [
          {
            id: REQUEST,
            userId: USER_ID,
            kind: 'export',
            status: 'queued',
            requestedAt: at,
            dueBy: '2099-12-08T04:30:00.000Z',
            completedAt: null,
            downloadExpiresAt: null,
          },
        ],
        nextCursor: null,
      },
    },
    [list.route]: (req) => {
      const params = new URLSearchParams(req.search);
      asked.push(params);
      const cursor = params.get('cursor');
      if (cursor !== null && refuse()) {
        return { status: 403, body: { error: { code: 'forbidden', message: 'Not allowed.' } } };
      }
      const from = Number(cursor ?? 0);
      const to = Math.min(from + Number(params.get('limit') ?? total), total);
      return {
        status: 200,
        body: {
          items: Array.from({ length: to - from }, (_, i) => list.row(from + i)),
          nextCursor: to < total ? String(to) : null,
        },
      };
    },
  });
  return asked;
}

const cursors = (asked: URLSearchParams[]) => asked.map((p) => p.get('cursor'));

describe.each(LISTS)('$name', (list) => {
  const { limit } = list;
  const shown = (n: number) => within(list.rows()[n]!).queryAllByText(list.shows(n)).length > 0;

  it('shows one page, then the rest below it, and keeps the keyboard there', async () => {
    const asked = serve(list, limit + 3);
    await list.open();
    const more = await screen.findByRole('button', { name: 'Load more' });
    expect(list.rows()).toHaveLength(limit);
    expect(shown(0)).toBe(true);
    more.focus();
    fireEvent.click(more);
    await waitFor(() => expect(list.rows()).toHaveLength(limit + 3));
    expect(shown(limit - 1)).toBe(true);
    expect(shown(limit + 2)).toBe(true);
    expect(asked.map((p) => p.get('limit'))).toEqual([String(limit), String(limit)]);
    expect(cursors(asked)).toEqual([null, String(limit)]);
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    const last = list.rows().at(-1)!;
    const focused = document.activeElement!;
    expect(focused).not.toBe(document.body);
    expect(last.compareDocumentPosition(focused) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('a next page that fails leaves the rows, and "Try again" asks for that page only', async () => {
    let refuse = true;
    const asked = serve(list, limit + 3, () => refuse);
    await list.open();
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    const again = await screen.findByRole('button', { name: 'Try again' });
    expect(list.rows()).toHaveLength(limit);
    refuse = false;
    fireEvent.click(again);
    await waitFor(() => expect(list.rows()).toHaveLength(limit + 3));
    expect(cursors(asked)).toEqual([null, String(limit), String(limit)]);
  });

  it('nothing to list: says so, with nothing to load', async () => {
    serve(list, 0);
    await list.open();
    expect(await screen.findByText(list.empty)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });
});
