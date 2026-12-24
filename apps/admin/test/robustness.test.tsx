import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeApi, me, renderApp, USER_ID, userDetail } from './support';

/** A page that breaks, lists longer than one page, and a sign-in that ends mid-session. */
const at = '2026-12-05T04:30:00.000Z';
const ok = (body: unknown) => ({ status: 200, body });
const page = <T,>(items: T[], nextCursor: string | null = null) => ok({ items, nextCursor });
const detail = ok(userDetail());
const user = { 'GET /admin/users/:id': detail };
const emptyPage = page([]);

const entry = {
  id: '0193a1b2-0000-7000-8000-0000000000cc',
  at,
  actorType: 'staff',
  actor: '0193a1b2-0000-7000-8000-00000000a11e',
  action: 'user.reveal',
  targetUserId: USER_ID,
  reason: 'Support request: Ticket 4821',
};

describe('every page has an error boundary', () => {
  // The error is thrown while rendering, so React logs it too.
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it.each([
    ['A-02 user', `/users/${USER_ID}`, 'GET /admin/users/:id', detail, {}],
    ['A-02 coins', `/users/${USER_ID}?tab=coins`, 'GET /admin/users/:id/coins', emptyPage, user],
    [
      'A-02 referrals',
      `/users/${USER_ID}?tab=referrals`,
      'GET /admin/users/:id/referrals',
      emptyPage,
      user,
    ],
    [
      'A-02 notifications',
      `/users/${USER_ID}?tab=notifications`,
      'GET /admin/users/:id/notifications',
      emptyPage,
      user,
    ],
    ['A-05 privacy requests', '/privacy-requests', 'GET /admin/privacy/requests', emptyPage, {}],
    ['A-07 referral review', '/referrals/review', 'GET /admin/referrals/review', emptyPage, {}],
    [
      'A-08 config',
      '/config',
      'GET /admin/config',
      ok({
        version: 3,
        flags: {},
        values: {},
        minSupportedAppVersion: { android: '1.0.0', ios: '1.0.0' },
        publishedAt: at,
        publishedBy: 'admin@paisaroll.com',
      }),
      {},
    ],
    ['A-09 content', '/content', 'GET /admin/content', emptyPage, {}],
    ['A-10 audit log', '/audit', 'GET /admin/audit', emptyPage, {}],
    ['A-11 staff', '/staff', 'GET /admin/staff', emptyPage, {}],
  ])(
    '%s: an answer it can’t draw shows the error, and "Try again" asks again',
    async (_name, path, route, good, others) => {
      let broken = true;
      fakeApi({
        'GET /admin/me': me('admin'),
        ...others,
        [route]: () => (broken ? ok({ items: [null], nextCursor: null }) : good),
      });
      renderApp(path);
      expect((await screen.findByRole('alert')).textContent).toContain(
        'Something went wrong. Please try again.',
      );
      expect(screen.getByRole('navigation', { name: 'Main' })).toBeDefined();
      broken = false;
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByRole('heading', { level: 1 })).toBeDefined();
      await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    },
  );

  it('A-01: a search answer it can’t draw shows the error, and the page comes back', async () => {
    fakeApi({ 'GET /admin/me': me('viewer'), 'POST /admin/users/search': ok({ users: [null] }) });
    renderApp('/users');
    fireEvent.change(await screen.findByLabelText('Mobile number, user ID or invite code'), {
      target: { value: '98765 43210' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Something went wrong.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Find a user' })).toBeDefined();
  });

  it('one broken page leaves the others working', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/audit': page([null]),
      'GET /admin/content': emptyPage,
    });
    renderApp('/audit');
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('link', { name: 'Content' }));
    expect(await screen.findByText('No content yet.')).toBeDefined();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('lists longer than one page', () => {
  const content = {
    key: 'faq.coins.cash',
    locale: 'en',
    kind: 'faq',
    body: 'Coins have no cash value.',
    version: 30,
    status: 'published',
    updatedAt: at,
    updatedBy: 'support@paisaroll.com',
    publishedAt: at,
    publishedBy: 'admin@paisaroll.com',
    legalSignoffOn: null,
  };

  it('A-09: the version history reaches versions past the first page', async () => {
    const versions = (from: number, to: number) =>
      Array.from({ length: from - to + 1 }, (_, i) => ({
        ...content,
        version: from - i,
        status: from - i === 30 ? 'published' : 'retired',
      }));
    const api = fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/content': page([content]),
      'GET /admin/content/:key/versions': (req) =>
        new URLSearchParams(req.search).get('cursor') === 'v6'
          ? page(versions(5, 1))
          : page(versions(30, 6), 'v6'),
    });
    renderApp('/content');
    fireEvent.click(await screen.findByRole('button', { name: 'faq.coins.cash' }));
    const history = within(await screen.findByRole('region', { name: 'Version history' }));
    await history.findByRole('button', { name: 'Roll back to version 6' });
    fireEvent.click(history.getByRole('button', { name: 'Load more' }));
    expect(await history.findByRole('button', { name: 'Roll back to version 1' })).toBeDefined();
    expect(history.getByRole('button', { name: 'Roll back to version 29' })).toBeDefined();
    expect(history.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect(api.calls.filter((c) => c.path.endsWith('/versions'))).toHaveLength(2);
  });

  const request = {
    id: '0193a1b2-0000-7000-8000-000000000001',
    userId: USER_ID,
    kind: 'export',
    status: 'queued',
    requestedAt: at,
    dueBy: '2099-12-08T04:30:00.000Z',
    completedAt: null,
    downloadExpiresAt: null,
  };
  const coin = {
    id: '0193a1b2-0000-7000-8000-0000000000c1',
    type: 'earn',
    reason: 'streak_week',
    coins: 20,
    on: '2026-12-03',
    expiresOn: '2027-12-03',
    detail: null,
    actor: 'user',
    createdAt: at,
  };
  const notification = {
    id: '0193a1b2-0000-7000-8000-0000000000a1',
    kind: 'N01',
    channel: 'push',
    status: 'sent',
    skipReason: null,
    createdAt: at,
    scheduledFor: at,
    sentAt: at,
  };
  const referral = {
    id: '0193a1b2-0000-7000-8000-0000000000aa',
    referrerId: USER_ID,
    friendId: '0193a1b2-0000-7000-8000-0000000000bb',
    status: 'pending_review',
    flags: [],
    referrerMonthCount: 1,
    createdAt: at,
  };

  it.each([
    ['A-02 coins', `/users/${USER_ID}?tab=coins`, 'GET /admin/users/:id/coins', coin],
    [
      'A-02 notifications',
      `/users/${USER_ID}?tab=notifications`,
      'GET /admin/users/:id/notifications',
      notification,
    ],
    ['A-05 privacy requests', '/privacy-requests', 'GET /admin/privacy/requests', request],
    ['A-07 referral review', '/referrals/review', 'GET /admin/referrals/review', referral],
    ['A-09 content', '/content', 'GET /admin/content', content],
    ['A-10 audit log', '/audit', 'GET /admin/audit', entry],
  ])(
    '%s: keeps the rows shown when the next page fails, and tries that page again',
    async (_name, path, route, item) => {
      let down = true;
      const next = { ...item, id: '0193a1b2-0000-7000-8000-0000000000ff', key: 'faq.next' };
      const asked: (string | null)[] = [];
      fakeApi({
        'GET /admin/me': me('viewer'),
        ...user,
        [route]: (req) => {
          const params = new URLSearchParams(req.search);
          const cursor = params.get('cursor');
          expect(Number(params.get('limit'))).toBeLessThanOrEqual(100); // the api's largest page
          asked.push(cursor);
          if (cursor === null) return page([item], 'p2');
          return down
            ? { status: 400, body: { error: { code: 'invalid_request', message: 'Not now.' } } }
            : page([next]);
        },
      });
      renderApp(path);
      fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));
      expect((await screen.findByRole('alert')).textContent).toContain('Not now.');
      expect(screen.getAllByRole('row')).toHaveLength(2);

      down = false;
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(3));
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
      expect(asked).toEqual([null, 'p2', 'p2']);
    },
  );
});

describe('the sign-in ends mid-session (auth-sessions §8)', () => {
  /** IAP's own answer: a 401 with no error code of ours. */
  const expired = { status: 401 };
  const EXPIRED = 'Your sign-in has expired. Reload the page to sign in again.';
  const reload = vi.fn();
  beforeEach(() => {
    reload.mockReset();
    vi.stubGlobal('location', {
      origin: window.location.origin,
      href: window.location.href,
      reload,
    });
  });

  it('on a page: says so, and "Try again" reloads, which is what signs them in', async () => {
    const api = fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/content': emptyPage,
      'GET /admin/audit': expired,
    });
    renderApp('/content');
    await screen.findByText('No content yet.');
    fireEvent.click(screen.getByRole('link', { name: 'Audit log' }));
    expect((await screen.findByRole('alert')).textContent).toContain(EXPIRED);
    const asked = api.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(api.calls).toHaveLength(asked); // asking again without signing in can't work
  });

  it('in a form: says so and keeps what was typed, so it can be sent after signing in in another tab', async () => {
    let signedIn = false;
    const api = fakeApi({
      'GET /admin/me': me('support'),
      ...user,
      'POST /admin/users/:id/sessions/revoke': () => (signedIn ? { status: 204 } : expired),
    });
    renderApp(`/users/${USER_ID}?tab=devices`);
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out everywhere' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Sign out everywhere' }));
    const note = dialog.getByLabelText(/^Note/) as HTMLTextAreaElement;
    fireEvent.change(note, { target: { value: 'Ticket 4821' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Sign out everywhere' }));
    expect((await dialog.findByRole('alert')).textContent).toContain(EXPIRED);
    expect(note.value).toBe('Ticket 4821');
    expect(reload).not.toHaveBeenCalled();

    signedIn = true;
    fireEvent.click(dialog.getByRole('button', { name: 'Sign out everywhere' }));
    expect(
      await screen.findByText('Signed out on every device.', { selector: '.notice' }),
    ).toBeDefined();
    expect(api.writes()).toHaveLength(2);
  });

  it('on the CSV export: says so, not that the export broke', async () => {
    fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/audit': emptyPage,
      'GET /admin/audit/export': expired,
    });
    renderApp('/audit');
    fireEvent.click(await screen.findByRole('button', { name: 'Export CSV' }));
    expect((await screen.findByRole('alert')).textContent).toContain(EXPIRED);
  });
});
