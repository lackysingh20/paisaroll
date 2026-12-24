import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeApi, me, renderApp, USER_ID, userDetail } from './support';

/**
 * Every list the console pages: its first page, its last page, nothing found, a filter kept from
 * page to page, a place in the list the api no longer accepts, and 10,000 rows.
 */
const at = '2026-12-05T04:30:00.000Z';
const uid = (n: number) => `0193a1b2-0000-7000-8000-${String(n).padStart(12, '0')}`;

const request = (n: number) => ({
  id: uid(n),
  userId: `${String(n).padStart(8, '0')}-0000-7000-8000-000000000000`,
  kind: 'export',
  status: 'queued',
  requestedAt: at,
  dueBy: '2099-12-08T04:30:00.000Z',
  completedAt: null,
  downloadExpiresAt: null,
});
const referral = (n: number) => ({
  id: uid(n),
  referrerId: USER_ID,
  friendId: uid(n),
  status: 'pending_review',
  flags: [],
  referrerMonthCount: n,
  createdAt: at,
});
const text = (n: number) => ({
  key: `faq.item.${n}`,
  locale: 'en',
  kind: 'faq',
  body: 'Coins have no cash value.',
  version: 1,
  status: 'published',
  updatedAt: at,
  updatedBy: 'support@paisaroll.com',
  publishedAt: at,
  publishedBy: 'admin@paisaroll.com',
  legalSignoffOn: null,
});
const auditRow = (n: number) => ({
  id: uid(n),
  at,
  actorType: 'staff',
  actor: uid(1),
  action: 'user.reveal',
  targetUserId: null,
  reason: `Reason ${n}`,
});
const coin = (n: number) => ({
  id: uid(n),
  type: 'earn',
  reason: 'streak_week',
  coins: n + 1,
  on: '2026-12-03',
  expiresOn: null,
  detail: null,
  actor: 'system',
  createdAt: at,
});
const notification = (n: number) => ({
  id: uid(n),
  kind: `N${n}`,
  channel: 'push',
  status: 'sent',
  skipReason: null,
  createdAt: at,
  scheduledFor: at,
  sentAt: at,
});

interface List {
  name: string;
  path: string;
  route: string;
  limit: number;
  row: (n: number) => object;
  /** What identifies row `n` on screen. */
  shows: (n: number) => string;
  empty: string;
  /** The order the docs give, in the table's own caption. */
  order?: RegExp;
}
const LISTS: List[] = [
  {
    name: 'A-02 coins',
    path: `/users/${USER_ID}?tab=coins`,
    route: 'GET /admin/users/:id/coins',
    limit: 25,
    row: coin,
    shows: (n) => `+${n + 1}`,
    empty: 'No coin entries yet.',
    order: /newest first/,
  },
  {
    name: 'A-02 notifications',
    path: `/users/${USER_ID}?tab=notifications`,
    route: 'GET /admin/users/:id/notifications',
    limit: 25,
    row: notification,
    shows: (n) => `N${n}`,
    empty: 'No notifications planned or sent.',
    order: /newest first/,
  },
  {
    name: 'A-05 privacy requests',
    path: '/privacy-requests',
    route: 'GET /admin/privacy/requests',
    limit: 25,
    row: request,
    shows: (n) => String(n).padStart(8, '0'),
    empty: 'No requests waiting.',
    order: /oldest due first/,
  },
  {
    name: 'A-07 referral review',
    path: '/referrals/review',
    route: 'GET /admin/referrals/review',
    limit: 25,
    row: referral,
    shows: (n) => String(n),
    empty: 'No referrals waiting for review.',
  },
  {
    name: 'A-09 content',
    path: '/content',
    route: 'GET /admin/content',
    limit: 50,
    row: text,
    shows: (n) => `faq.item.${n}`,
    empty: 'No content yet.',
  },
  {
    name: 'A-10 audit log',
    path: '/audit',
    route: 'GET /admin/audit',
    limit: 50,
    row: auditRow,
    shows: (n) => `Reason ${n}`,
    empty: 'No entries.',
    order: /newest first/,
  },
];

const badRequest = {
  status: 400,
  body: { error: { code: 'invalid_request', message: 'Some details are not valid.' } },
};

/** An api holding `total` rows, paged by cursor as admin-api does. A cursor is the next row's number. */
function serve(
  list: Pick<List, 'route' | 'row'>,
  total: number,
  { stale = () => false, wait }: { stale?: () => boolean; wait?: Promise<void> } = {},
) {
  const asked: URLSearchParams[] = [];
  fakeApi({
    'GET /admin/me': me('support'),
    'GET /admin/users/:id': { status: 200, body: userDetail() },
    [list.route]: async (req) => {
      const params = new URLSearchParams(req.search);
      asked.push(params);
      const cursor = params.get('cursor');
      if (cursor !== null) await wait;
      if (cursor !== null && stale()) return badRequest;
      const from = cursor === null ? 0 : Number(cursor);
      const to = Math.min(from + Number(params.get('limit')), total);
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

/** An answer that waits until the test lets it go. */
function held() {
  let resolve = () => {};
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve: () => resolve() };
}

const bodyRows = () => screen.getAllByRole('row').slice(1);
const cursors = (asked: URLSearchParams[]) => asked.map((p) => p.get('cursor'));

describe.each(LISTS)('$name', (list) => {
  const { limit, path } = list;
  const shown = (n: number) => within(bodyRows()[n]!).queryAllByText(list.shows(n)).length > 0;

  it('first page: one page of rows, in the api’s order, with more to load', async () => {
    const asked = serve(list, 10_000);
    renderApp(path);
    expect(await screen.findByRole('button', { name: 'Load more' })).toBeDefined();
    expect(bodyRows()).toHaveLength(limit);
    expect(shown(0)).toBe(true);
    expect(shown(limit - 1)).toBe(true);
    if (list.order) expect(screen.getByRole('table', { name: list.order })).toBeDefined();
    expect(asked).toHaveLength(1);
    expect(asked[0]!.get('limit')).toBe(String(limit));
    expect(asked[0]!.has('cursor')).toBe(false);
  });

  it('last page: adds its rows below, stops offering more, and keeps the keyboard there', async () => {
    const asked = serve(list, limit + 3);
    renderApp(path);
    const more = await screen.findByRole('button', { name: 'Load more' });
    more.focus();
    fireEvent.click(more);
    await waitFor(() => expect(bodyRows()).toHaveLength(limit + 3));
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect(cursors(asked)).toEqual([null, String(limit)]);
    const focused = document.activeElement!;
    expect(focused).not.toBe(document.body);
    // After the table, so Tab goes on from there and not back through every row.
    const table = screen.getByRole('table');
    expect(table.compareDocumentPosition(focused) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('a middle page: "Load more" keeps the focus while it loads and after', async () => {
    const { promise: wait, resolve: answer } = held();
    serve(list, limit * 3, { wait });
    renderApp(path);
    const more = await screen.findByRole('button', { name: 'Load more' });
    more.focus();
    fireEvent.click(more);
    expect((await screen.findByRole('button', { name: 'Loading…' })).hasAttribute('disabled')).toBe(
      false,
    );
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Loading…' }));
    answer();
    await waitFor(() => expect(bodyRows()).toHaveLength(limit * 2));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Load more' }));
  });

  it('pressing "Load more" twice asks for the page once', async () => {
    const { promise: wait, resolve: answer } = held();
    const asked = serve(list, limit * 3, { wait });
    renderApp(path);
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Loading…' }));
    answer();
    await waitFor(() => expect(bodyRows()).toHaveLength(limit * 2));
    expect(cursors(asked)).toEqual([null, String(limit)]);
  });

  it('nothing to list: says so, with no table and nothing to load', async () => {
    serve(list, 0);
    renderApp(path);
    expect(await screen.findByText(list.empty)).toBeDefined();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });

  it('a place the api keeps refusing: "Try again" starts the list over', async () => {
    let stale = true;
    const asked = serve(list, limit * 3, { stale: () => stale });
    renderApp(path);
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(cursors(asked)).toEqual([null, String(limit), String(limit)]));
    expect(bodyRows()).toHaveLength(limit);
    // Refused twice, so the place is out of date, not the connection.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Try again' })).toBeDefined());
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(cursors(asked).at(-1)).toBeNull();
    stale = false;
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(bodyRows()).toHaveLength(limit * 2));
  });
});

describe('A-08 a key’s change history', () => {
  it('reaches the first change, 10 at a time', async () => {
    const change = (version: number) => ({
      version,
      at,
      by: 'admin@paisaroll.com',
      from: true,
      to: false,
      reason: null,
    });
    const asked: (string | null)[] = [];
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/config': {
        status: 200,
        body: {
          version: 13,
          flags: { plusEnabled: false },
          values: {},
          minSupportedAppVersion: { android: '1.0.0', ios: '1.0.0' },
          publishedAt: at,
          publishedBy: 'admin@paisaroll.com',
        },
      },
      'GET /admin/config/schema': { status: 200, body: { keys: [] } },
      'GET /admin/config/keys/:key/history': (req) => {
        const cursor = new URLSearchParams(req.search).get('cursor');
        asked.push(cursor);
        return cursor === null
          ? {
              status: 200,
              body: {
                items: Array.from({ length: 10 }, (_, i) => change(13 - i)),
                nextCursor: '4',
              },
            }
          : { status: 200, body: { items: [change(3), change(2)], nextCursor: null } };
      },
    });
    renderApp('/config');
    fireEvent.click(await screen.findByText('Change history: plusEnabled'));
    const list = await screen.findByRole('list', { name: 'Changes to plusEnabled' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(10);
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(12));
    expect(within(list).getAllByRole('listitem').at(-1)!.textContent).toContain('version 2');
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect(asked).toEqual([null, '4']);
  });
});

describe('filters', () => {
  const FROM = '2026-11-30T18:30:00.000Z';
  const TO = '2026-12-05T18:30:00.000Z';
  it.each([
    [
      'A-05 kind and status',
      '/privacy-requests?kind=export&status=ready',
      LISTS[2]!,
      { kind: 'export', status: 'ready' },
      'No requests with this status.',
    ],
    ['A-09 kind', '/content?kind=insight', LISTS[4]!, { kind: 'insight' }, 'No content yet.'],
    [
      'A-10 user, staff member, action and days',
      `/audit?targetUserId=${USER_ID}&actor=${uid(1)}&action=user.reveal&from=2026-12-01&to=2026-12-05`,
      LISTS[5]!,
      { targetUserId: USER_ID, actor: uid(1), action: 'user.reveal', from: FROM, to: TO },
      'No entries.',
    ],
  ])('%s: sent with every page, and with nothing found', async (_name, path, list, sent, empty) => {
    const asked = serve(list, list.limit * 2);
    const view = renderApp(path);
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(bodyRows()).toHaveLength(list.limit * 2));
    expect(asked).toHaveLength(2);
    for (const params of asked) expect(Object.fromEntries(params)).toMatchObject(sent);
    view.unmount();

    serve(list, 0);
    renderApp(path);
    expect(await screen.findByText(empty)).toBeDefined();
  });

  it('A-05: changing the filter starts from the first page', async () => {
    const asked = serve(LISTS[2]!, 60);
    renderApp('/privacy-requests');
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(bodyRows()).toHaveLength(50));
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'ready' } });
    await waitFor(() => expect(asked).toHaveLength(3));
    expect(asked[2]!.get('status')).toBe('ready');
    expect(asked[2]!.has('cursor')).toBe(false);
    await waitFor(() => expect(bodyRows()).toHaveLength(25));
  });
});

describe('10,000 rows', () => {
  it('A-10: reaches the last row, each row once', async () => {
    const list = LISTS[5]!;
    const asked = serve(list, 10_000);
    const { queryClient } = renderApp('/audit');
    await screen.findByRole('button', { name: 'Load more' });
    // As if "Load more" had been pressed 198 times; the last press is the real button.
    queryClient.setQueryData(['audit', {}], () => ({
      pages: Array.from({ length: 199 }, (_, p) => ({
        items: Array.from({ length: 50 }, (_row, i) => list.row(p * 50 + i)),
        nextCursor: String((p + 1) * 50),
      })),
      pageParams: Array.from({ length: 199 }, (_, p) => (p === 0 ? undefined : String(p * 50))),
    }));
    const count = () => document.querySelectorAll('tbody tr').length;
    await waitFor(() => expect(count()).toBe(9_950));
    fireEvent.click(screen.getByText('Load more'));
    await waitFor(() => expect(count()).toBe(10_000));
    expect(asked.at(-1)!.get('cursor')).toBe('9950');
    const reasons = [...document.querySelectorAll('tbody tr td:last-child')].map(
      (td) => td.textContent,
    );
    expect(new Set(reasons).size).toBe(10_000);
    expect(reasons[0]).toBe('Reason 0');
    expect(reasons.at(-1)).toBe('Reason 9999');
    expect(screen.queryByText('Load more')).toBeNull();
  }, 20_000);
});
