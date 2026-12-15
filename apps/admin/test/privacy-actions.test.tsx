import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeApi, me, renderApp, USER_ID, userDetail } from './support';

const REQUEST_ID = '0193a1b2-0000-7000-8000-000000000001';
const queue = {
  status: 200,
  body: {
    items: [
      {
        id: REQUEST_ID,
        userId: USER_ID,
        kind: 'export',
        status: 'queued',
        requestedAt: '2026-12-05T04:30:00.000Z',
        dueBy: '2099-12-08T04:30:00.000Z',
        completedAt: null,
        downloadExpiresAt: null,
      },
    ],
    nextCursor: null,
  },
};

describe('A-05 notes on a privacy request', () => {
  it('gives a viewer no notes', async () => {
    fakeApi({ 'GET /admin/me': me('viewer'), 'GET /admin/privacy/requests': queue });
    renderApp('/privacy-requests');
    await screen.findByRole('cell', { name: 'Data export' });
    expect(screen.queryByRole('button', { name: /^Notes on/ })).toBeNull();
  });

  it('lets support read the notes and add one', async () => {
    const notes = [
      {
        id: '0193a1b2-0000-7000-8000-0000000000f1',
        at: '2026-12-05T05:00:00.000Z',
        actor: 'staff:0193a1b2-0000-7000-8000-0000000000d1',
        note: 'Asked the on-call engineer',
      },
    ];
    const api = fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/privacy/requests': queue,
      'GET /admin/privacy/requests/:id/notes': () => ({ status: 200, body: { items: notes } }),
      'POST /admin/privacy/requests/:id/notes': (req) => {
        const added = {
          id: '0193a1b2-0000-7000-8000-0000000000f2',
          at: '2026-12-05T06:00:00.000Z',
          actor: 'staff:me',
          note: (req.body as { note: string }).note,
        };
        notes.push(added);
        return { status: 201, body: added };
      },
    });
    renderApp('/privacy-requests');
    fireEvent.click(await screen.findByRole('button', { name: /^Notes on Data export/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Notes: Data export' });
    expect(await within(dialog).findByText('Asked the on-call engineer')).toBeDefined();
    const add = within(dialog).getByRole('button', { name: 'Add note' }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText('Add a note'), {
      target: { value: '  Engineer re-ran the job ' },
    });
    fireEvent.click(add);
    expect(await within(dialog).findByText('Engineer re-ran the job')).toBeDefined();
    expect(api.writes()).toEqual([
      expect.objectContaining({
        path: `/admin/privacy/requests/${REQUEST_ID}/notes`,
        body: { note: 'Engineer re-ran the job' },
      }),
    ]);
  });
});

describe('A-02 consents: support-recorded withdrawal', () => {
  const detail = {
    status: 200,
    body: userDetail({
      consents: [
        { type: 'terms_privacy', status: 'granted', updatedAt: '2026-12-01T05:00:00.000Z' },
        { type: 'marketing', status: 'granted', updatedAt: '2026-12-01T05:00:00.000Z' },
        { type: 'reminders', status: 'withdrawn', updatedAt: '2026-12-02T05:00:00.000Z' },
      ],
    }),
  };

  it('gives a viewer no withdrawal', async () => {
    fakeApi({ 'GET /admin/me': me('viewer'), 'GET /admin/users/:id': detail });
    renderApp(`/users/${USER_ID}?tab=consents`);
    await screen.findByText('Marketing');
    expect(screen.queryByRole('button', { name: /Record withdrawal/ })).toBeNull();
  });

  it('offers it only for a given consent that can be withdrawn, and needs a ticket and reason', async () => {
    const api = fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/users/:id': detail,
      'POST /admin/users/:id/consents/:type/withdraw': { status: 204 },
    });
    renderApp(`/users/${USER_ID}?tab=consents`);
    fireEvent.click(await screen.findByRole('button', { name: 'Record withdrawal: Marketing' }));
    expect(screen.queryByRole('button', { name: /Terms and privacy policy/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Reminders/ })).toBeNull();

    const dialog = await screen.findByRole('dialog', { name: 'Record withdrawal: Marketing' });
    const confirm = within(dialog).getByRole('button', {
      name: 'Record withdrawal',
    }) as HTMLButtonElement;
    fireEvent.change(within(dialog).getByLabelText(/Note/), {
      target: { value: 'Asked on WhatsApp' },
    });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText('Ticket or chat reference'), {
      target: { value: 'WA-2291' },
    });
    fireEvent.click(confirm);
    expect(
      await screen.findByText('Withdrawal recorded: Marketing.', { selector: '.notice' }),
    ).toBeDefined();
    await waitFor(() => expect(api.writes()).toHaveLength(1));
    expect(api.writes()[0]).toMatchObject({
      path: `/admin/users/${USER_ID}/consents/marketing/withdraw`,
      body: { reason: 'Support request: Asked on WhatsApp', ticketRef: 'WA-2291' },
    });
  });
});

describe('A-02 coin ledger and referrals tabs', () => {
  it('shows the coin ledger newest first, in words, with staff entries linked to the audit log', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'GET /admin/users/:id/coins': {
        status: 200,
        body: {
          items: [
            {
              id: '0193a1b2-0000-7000-8000-0000000000c1',
              type: 'earn',
              reason: 'support_adjustment',
              coins: 20,
              on: '2026-12-03',
              expiresOn: '2027-12-03',
              detail: 'support',
              actor: 'staff:0193a1b2-0000-7000-8000-0000000000d1',
              createdAt: '2026-12-03T04:00:00.000Z',
            },
            {
              id: '0193a1b2-0000-7000-8000-0000000000c2',
              type: 'spend',
              reason: 'streak_freeze',
              coins: -30,
              on: '2026-12-02',
              expiresOn: null,
              detail: null,
              actor: 'user',
              createdAt: '2026-12-02T04:00:00.000Z',
            },
          ],
          nextCursor: null,
        },
      },
    });
    renderApp(`/users/${USER_ID}?tab=coins`);
    expect(await screen.findByRole('cell', { name: 'Support adjustment' })).toBeDefined();
    expect(screen.getByRole('cell', { name: '+20' })).toBeDefined();
    expect(screen.getByRole('cell', { name: '-30' })).toBeDefined();
    const staff = screen.getByRole('link', { name: 'Staff' });
    expect(staff.getAttribute('href')).toContain('actor=0193a1b2-0000-7000-8000-0000000000d1');
  });

  it('shows referrals as referrer and as friend without who the other person is', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'GET /admin/users/:id/referrals': {
        status: 200,
        body: {
          items: [
            {
              id: '0193a1b2-0000-7000-8000-0000000000b1',
              side: 'referrer',
              status: 'pending_review',
              flags: ['attestation_failed'],
              createdAt: '2026-12-03T04:00:00.000Z',
            },
            {
              id: '0193a1b2-0000-7000-8000-0000000000b2',
              side: 'friend',
              status: 'rewarded',
              flags: [],
              createdAt: '2026-12-01T04:00:00.000Z',
            },
          ],
        },
      },
    });
    renderApp(`/users/${USER_ID}?tab=referrals`);
    expect(await screen.findByRole('cell', { name: 'Invited a friend' })).toBeDefined();
    expect(screen.getByRole('cell', { name: 'Was invited' })).toBeDefined();
    expect(screen.getByRole('cell', { name: 'Device check failed' })).toBeDefined();
    expect(screen.getByRole('tab', { name: 'Referrals' }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });
});
