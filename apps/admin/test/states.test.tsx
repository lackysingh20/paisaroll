import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeApi, me, renderApp, USER_ID, userDetail } from './support';

/**
 * screens.md §11's States column (L loading, E empty, Er error) for every admin view and tab:
 * a request still running shows "Loading…", a failed one shows admin-api's message with "Try
 * again", and "Try again" asks again.
 */
const emptyPage = { status: 200, body: { items: [], nextCursor: null } };
const down = {
  status: 503,
  body: { error: { code: 'service_unavailable', message: 'The service is busy. Try again soon.' } },
};
const never = () => new Promise<never>(() => {});

/** Answers 503 to the first three tries (App.tsx retries a 5xx twice), then `then`. */
function failThrice(then: { status: number; body: unknown }) {
  let calls = 0;
  return () => (calls++ < 3 ? down : then);
}

const detail = { status: 200, body: userDetail() };

interface View {
  name: string;
  path: string;
  role: 'viewer' | 'support' | 'admin';
  api: string;
  empty?: string;
  other?: Record<string, { status: number; body: unknown }>;
}

const views: View[] = [
  {
    name: 'A-05 privacy queue',
    path: '/privacy-requests',
    role: 'viewer',
    api: 'GET /admin/privacy/requests',
    empty: 'No requests waiting.',
  },
  {
    name: 'A-07 referral review',
    path: '/referrals/review',
    role: 'viewer',
    api: 'GET /admin/referrals/review',
    empty: 'No referrals waiting for review.',
  },
  {
    name: 'A-09 content',
    path: '/content',
    role: 'viewer',
    api: 'GET /admin/content',
    empty: 'No content yet.',
  },
  {
    name: 'A-10 audit log',
    path: '/audit',
    role: 'viewer',
    api: 'GET /admin/audit',
    empty: 'No entries.',
  },
  {
    name: 'A-11 staff',
    path: '/staff',
    role: 'admin',
    api: 'GET /admin/staff',
    empty: 'No staff yet.',
  },
  {
    name: 'A-08 config',
    path: '/config',
    role: 'admin',
    api: 'GET /admin/config',
  },
  {
    name: 'A-02 user detail',
    path: `/users/${USER_ID}`,
    role: 'viewer',
    api: 'GET /admin/users/:id',
  },
  {
    name: 'A-02 coins tab',
    path: `/users/${USER_ID}?tab=coins`,
    role: 'viewer',
    api: 'GET /admin/users/:id/coins',
    empty: 'No coin entries yet.',
    other: { 'GET /admin/users/:id': detail },
  },
  {
    name: 'A-02 referrals tab',
    path: `/users/${USER_ID}?tab=referrals`,
    role: 'viewer',
    api: 'GET /admin/users/:id/referrals',
    empty: 'No referrals.',
    other: { 'GET /admin/users/:id': detail },
  },
  {
    name: 'A-02 notifications tab',
    path: `/users/${USER_ID}?tab=notifications`,
    role: 'viewer',
    api: 'GET /admin/users/:id/notifications',
    empty: 'No notifications planned or sent.',
    other: { 'GET /admin/users/:id': detail },
  },
  {
    name: 'A-02 tracker tab',
    path: `/users/${USER_ID}?tab=tracker`,
    role: 'viewer',
    api: 'GET /admin/users/:id/tracker',
    other: { 'GET /admin/users/:id': detail },
  },
];

const emptyBody = (v: View) =>
  v.api === 'GET /admin/users/:id'
    ? detail
    : v.api.endsWith('/tracker') || v.api === 'GET /admin/config'
      ? null
      : emptyPage;

describe('every admin view shows loading, empty and error states (screens.md §11)', () => {
  it.each(views)('$name: "Loading…" while the request runs', async (v) => {
    fakeApi({ 'GET /admin/me': me(v.role), ...v.other, [v.api]: never });
    renderApp(v.path);
    expect(await screen.findByText('Loading…')).toBeTruthy();
  });

  it.each(views.filter((v) => v.empty))('$name: "$empty" when there is nothing', async (v) => {
    fakeApi({ 'GET /admin/me': me(v.role), ...v.other, [v.api]: emptyPage });
    renderApp(v.path);
    expect(await screen.findByText(v.empty!)).toBeTruthy();
  });

  it.each(views)(
    '$name: the error and "Try again", which asks again',
    async (v) => {
      const then = emptyBody(v);
      const api = fakeApi({
        'GET /admin/me': me(v.role),
        ...v.other,
        [v.api]: then ? failThrice(then) : () => down,
      });
      renderApp(v.path);
      // A 5xx is tried three times (App.tsx) before the error shows.
      const alert = await screen.findByRole('alert', {}, { timeout: 8000 });
      expect(alert.textContent).toContain('The service is busy. Try again soon.');
      const asked = () =>
        api.calls.filter((c) => c.method === 'GET' && c.path.match(pathOf(v))).length;
      const before = asked();
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await waitFor(() => expect(asked()).toBe(before + 1));
    },
    15_000,
  );
});

/** The request path a view's api key matches. */
function pathOf(v: View) {
  return new RegExp(`^${v.api.split(' ')[1]!.replace(/:[^/]+/g, '[^/]+')}$`);
}

describe('errors inside a form or dialog', () => {
  it('A-01: a failed search shows the error, and the number stays out of the URL', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'POST /admin/users/search': {
        status: 400,
        body: { error: { code: 'invalid_request', message: 'Check the number and try again.' } },
      },
    });
    const { history } = renderApp('/users');
    fireEvent.change(await screen.findByLabelText('Mobile number, user ID or invite code'), {
      target: { value: '98765 43210' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Check the number and try again.',
    );
    expect(history.location.href).not.toContain('98765');
  });

  it('A-06: a refused adjustment shows the error in the dialog and no new balance', async () => {
    fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/users/:id': detail,
      'POST /admin/coins/adjust': {
        status: 409,
        body: { error: { code: 'insufficient_coins', message: 'Not enough coins to remove.' } },
      },
    });
    renderApp(`/users/${USER_ID}?tab=coins`);
    fireEvent.click(await screen.findByRole('button', { name: 'Adjust coins' }));
    const dialog = await screen.findByRole('dialog', { name: 'Adjust coins' });
    fireEvent.click(within(dialog).getByLabelText('Remove'));
    fireEvent.change(within(dialog).getByLabelText('Coins'), { target: { value: '50' } });
    fireEvent.change(within(dialog).getByLabelText(/Note/), {
      target: { value: 'Duplicate award' },
    });
    fireEvent.change(within(dialog).getByLabelText('Why is this needed?'), {
      target: { value: 'Bug fix' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adjust coins' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain(
      'Not enough coins to remove.',
    );
    expect(screen.queryByText(/New balance/)).toBeNull();
  });

  it('A-04: a failed sign-out shows the error in the dialog and no confirmation', async () => {
    fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/users/:id': detail,
      'POST /admin/users/:id/sessions/revoke': {
        status: 404,
        body: { error: { code: 'not_found', message: 'Not found.' } },
      },
    });
    renderApp(`/users/${USER_ID}?tab=devices`);
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out everywhere' }));
    const dialog = await screen.findByRole('dialog', { name: 'Sign out everywhere' });
    fireEvent.change(within(dialog).getByLabelText('Why is this needed?'), {
      target: { value: 'Fraud review' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Note/), { target: { value: 'Lost phone' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sign out everywhere' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('Not found.');
    expect(screen.queryByText('Signed out on every device.')).toBeNull();
  });
});
