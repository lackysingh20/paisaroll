import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { StaffRole } from '../src/api/client';
import { fakeApi, me, renderApp, USER_ID, userDetail } from './support';

/**
 * PRD §13.1's role table, as the console shows it. admin-api enforces the same table
 * (admin-authz.test.ts); these tests check that no one is offered an action they can't do.
 */
const forbidden = {
  status: 403,
  body: { error: { code: 'forbidden', message: "You don't have access to this." } },
};
const page = <T,>(items: T[]) => ({ status: 200, body: { items, nextCursor: null } });

const ROLES: StaffRole[] = ['viewer', 'support', 'admin'];
const user = {
  status: 200,
  body: userDetail({
    otpLockedUntil: '2099-12-06T05:00:00.000Z',
    consents: [{ type: 'marketing', status: 'granted', updatedAt: '2026-12-01T05:00:00.000Z' }],
  }),
};
const referral = {
  id: '0193a1b2-0000-7000-8000-0000000000aa',
  referrerId: USER_ID,
  friendId: '0193a1b2-0000-7000-8000-0000000000bb',
  status: 'pending_review',
  flags: [],
  referrerMonthCount: 0,
  createdAt: '2026-12-05T04:30:00.000Z',
};
const overdueExport = {
  id: '0193a1b2-0000-7000-8000-000000000001',
  userId: USER_ID,
  kind: 'export',
  status: 'queued',
  requestedAt: '2026-12-01T04:30:00.000Z',
  dueBy: '2026-12-04T04:30:00.000Z',
  completedAt: null,
  downloadExpiresAt: null,
};
const config = {
  version: 3,
  flags: { plusEnabled: false },
  values: {},
  minSupportedAppVersion: { android: '1.0.0', ios: '1.0.0' },
  publishedAt: '2026-12-05T04:30:00.000Z',
  publishedBy: 'admin@paisaroll.com',
};

interface Action {
  name: string;
  path: string;
  button: RegExp;
  /** Text that is there for every role once the screen has loaded. */
  loaded: RegExp;
  lowest: StaffRole;
}

const actions: Action[] = [
  {
    name: 'A-03 reveal',
    path: `/users/${USER_ID}`,
    button: /^Reveal mobile number$/,
    loaded: /^Mobile$/,
    lowest: 'support',
  },
  {
    name: 'A-04 sign out everywhere',
    path: `/users/${USER_ID}?tab=devices`,
    button: /^Sign out everywhere$/,
    loaded: /^OTP locked until/,
    lowest: 'support',
  },
  {
    name: 'A-04 unlock OTP',
    path: `/users/${USER_ID}?tab=devices`,
    button: /^Unlock OTP$/,
    loaded: /^OTP locked until/,
    lowest: 'support',
  },
  {
    name: 'A-02 record a consent withdrawal',
    path: `/users/${USER_ID}?tab=consents`,
    button: /^Record withdrawal: Marketing$/,
    loaded: /^Marketing$/,
    lowest: 'support',
  },
  {
    name: 'A-05 notes',
    path: '/privacy-requests',
    button: /^Notes on Data export/,
    loaded: /^Overdue by/,
    lowest: 'support',
  },
  {
    name: 'A-05 retry',
    path: '/privacy-requests',
    button: /^Retry Data export/,
    loaded: /^Overdue by/,
    lowest: 'support',
  },
  {
    name: 'A-06 adjust coins',
    path: `/users/${USER_ID}?tab=coins`,
    button: /^Adjust coins$/,
    loaded: /^No coin entries yet/,
    lowest: 'admin',
  },
  {
    name: 'A-07 decide a referral',
    path: '/referrals/review',
    button: /^Review$/,
    loaded: /^Waiting for review$/,
    lowest: 'support',
  },
  {
    name: 'A-08 edit config',
    path: '/config',
    button: /^Edit$/,
    loaded: /^Version 3, published/,
    lowest: 'admin',
  },
  {
    name: 'A-10 export CSV',
    path: '/audit',
    button: /^Export CSV$/,
    loaded: /^No entries/,
    lowest: 'admin',
  },
];

function serve(role: StaffRole) {
  return fakeApi({
    'GET /admin/me': me(role),
    'GET /admin/users/:id': user,
    'GET /admin/users/:id/coins': page([]),
    'GET /admin/privacy/requests': page([overdueExport]),
    'GET /admin/referrals/review': page([referral]),
    'GET /admin/config': { status: 200, body: config },
    'GET /admin/audit': page([]),
  });
}

describe('each role is offered only what PRD §13.1 allows it', () => {
  const cases = actions.flatMap((a) =>
    ROLES.map((role) => ({
      ...a,
      role,
      offered: ROLES.indexOf(role) >= ROLES.indexOf(a.lowest),
    })),
  );
  it.each(cases)(
    '$name, $role: offered = $offered',
    async ({ path, button, loaded, role, offered }) => {
      serve(role);
      renderApp(path);
      expect(await screen.findByText(loaded)).toBeDefined();
      expect(screen.queryAllByRole('button', { name: button })).toHaveLength(offered ? 1 : 0);
    },
  );
});

describe('A-11 opened by its address without the admin role', () => {
  it.each(['viewer', 'support'] as const)(
    'tells a %s they have no access, and offers no form to add staff',
    async (role) => {
      fakeApi({ 'GET /admin/me': me(role), 'GET /admin/staff': forbidden });
      renderApp('/staff');
      expect((await screen.findByRole('alert')).textContent).toContain(
        "You don't have access to this.",
      );
      expect(screen.queryByRole('form', { name: 'Add a staff member' })).toBeNull();
    },
  );
});

describe('A-05 retry is offered only for an overdue export that is not ready yet (CL 88)', () => {
  it.each([
    { what: 'an export still inside its time', over: { dueBy: '2099-12-04T04:30:00.000Z' } },
    { what: 'an export that is ready', over: { status: 'ready' } },
    { what: 'a deletion', over: { kind: 'delete', status: 'scheduled' } },
  ])('not for $what', async ({ over }) => {
    fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/privacy/requests': page([{ ...overdueExport, ...over }]),
    });
    renderApp('/privacy-requests');
    expect(await screen.findByRole('button', { name: /^Notes on/ })).toBeDefined();
    expect(screen.queryByRole('button', { name: /^Retry/ })).toBeNull();
  });
});

describe('A-07 approve (PRD §13.7)', () => {
  it('sends the decision with its reason, and asks for the list again', async () => {
    const api = fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/referrals/review': page([referral]),
      'POST /admin/referrals/:id/decision': {
        status: 200,
        body: { ...referral, status: 'approved' },
      },
    });
    renderApp('/referrals/review');
    fireEvent.click(await screen.findByRole('button', { name: 'Review' }));
    const dialog = await screen.findByRole('dialog', { name: 'Review referral' });
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Approve' }));
    expect(within(dialog).getByText(/^Approving credits 100 coins/)).toBeDefined();
    fireEvent.change(within(dialog).getByLabelText(/Note/), {
      target: { value: 'Two different phones' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('Referral approved.', { selector: '.notice' })).toBeDefined();
    expect(api.writes()).toEqual([
      expect.objectContaining({
        path: `/admin/referrals/${referral.id}/decision`,
        body: { decision: 'approve', reason: 'Fraud review: Two different phones' },
      }),
    ]);
    await waitFor(() =>
      expect(api.calls.filter((c) => c.path === '/admin/referrals/review')).toHaveLength(2),
    );
  });
});
