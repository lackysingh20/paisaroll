import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeApi, me, renderApp, USER_ID, userDetail } from './support';

/**
 * Opening a member takes the keyboard and the screen reader to the member's heading: the link that
 * was pressed is gone, so focus would otherwise fall to the top of the page. And "Review" says
 * which referral it opens (accessibility-admin-checklist.md S-1 and S-4).
 */
const at = '2026-12-05T04:30:00.000Z';
const FRIEND_ID = '0293c4d5-0000-7000-8000-0000000000bb';
const ok = (body: unknown) => ({ status: 200, body });
const page = <T,>(items: T[]) => ok({ items, nextCursor: null });

const referral = {
  id: '0193a1b2-0000-7000-8000-0000000000aa',
  referrerId: USER_ID,
  friendId: FRIEND_ID,
  status: 'pending_review',
  flags: ['repeat_device'],
  referrerMonthCount: 1,
  createdAt: at,
};

const routes: Parameters<typeof fakeApi>[0] = {
  'GET /admin/me': me('support'),
  'POST /admin/users/search': ok({
    users: [
      {
        id: USER_ID,
        phoneMasked: '+91 ••••• ••210',
        nameInitials: 'AR',
        createdAt: at,
        status: 'active',
      },
    ],
  }),
  'GET /admin/users/:id': ok(userDetail()),
  'GET /admin/privacy/requests': page([
    {
      id: '0193a1b2-0000-7000-8000-000000000001',
      userId: USER_ID,
      kind: 'export',
      status: 'queued',
      requestedAt: at,
      dueBy: at,
      completedAt: null,
      downloadExpiresAt: null,
    },
  ]),
  'GET /admin/referrals/review': page([referral]),
};

const heading = () => screen.findByRole('heading', { level: 1, name: /^User \+91/ });

/** What a browser does with Enter on a focused link. */
function press(link: HTMLElement) {
  link.focus();
  expect(document.activeElement).toBe(link);
  fireEvent.click(link);
}

describe('opening a member moves focus to its heading', () => {
  it('from a search result', async () => {
    fakeApi(routes);
    renderApp('/users');
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    press(await screen.findByRole('link', { name: '+91 ••••• ••210' }));
    const title = await heading();
    await waitFor(() => expect(document.activeElement).toBe(title));
  });

  it('from a user ID typed in the search', async () => {
    fakeApi(routes);
    renderApp('/users');
    const field = await screen.findByRole('searchbox');
    field.focus();
    fireEvent.change(field, { target: { value: USER_ID } });
    fireEvent.submit(field.closest('form')!);
    const title = await heading();
    await waitFor(() => expect(document.activeElement).toBe(title));
  });

  it.each(['/privacy-requests', '/referrals/review'])('from %s', async (path) => {
    fakeApi(routes);
    renderApp(path);
    const cells = await screen.findAllByRole('cell');
    press(within(cells.find((c) => c.querySelector('a'))!).getByRole('link'));
    const title = await heading();
    await waitFor(() => expect(document.activeElement).toBe(title));
  });

  it('but not when someone has already moved on while it loads', async () => {
    fakeApi(routes);
    renderApp('/privacy-requests');
    press(await screen.findByRole('link', { name: USER_ID.slice(0, 8) }));
    const elsewhere = screen.getByRole('link', { name: 'Audit log' });
    elsewhere.focus();
    await heading();
    expect(document.activeElement).toBe(elsewhere);
  });

  it('and not when the page is opened directly, so Tab starts at the skip link', async () => {
    fakeApi(routes);
    renderApp(`/users/${USER_ID}`);
    await heading();
    expect(document.activeElement).toBe(document.body);
  });
});

describe('A-07: Review says which referral', () => {
  it('is described by the referrer and the friend, in the table’s own words', async () => {
    fakeApi({
      ...routes,
      'GET /admin/referrals/review': page([
        referral,
        {
          ...referral,
          id: '0193a1b2-0000-7000-8000-0000000000ab',
          friendId: '0393c4d5-0000-7000-8000-0000000000bc',
        },
      ]),
    });
    renderApp('/referrals/review');
    const said = (await screen.findAllByRole('button', { name: 'Review' })).map((button) =>
      (button.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent)
        .join(' '),
    );
    expect(said).toEqual([
      'Referrer 0193a1b2 Friend 0293c4d5',
      'Referrer 0193a1b2 Friend 0393c4d5',
    ]);
  });
});
