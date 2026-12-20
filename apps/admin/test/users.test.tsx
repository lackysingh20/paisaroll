import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { normalisePhone } from '../src/screens/UserSearch';
import { REVEAL_MS } from '../src/screens/UserDetail';
import { fakeApi, me, renderApp, USER_ID, userDetail } from './support';

const TICKET = 'Ticket 4821, cannot sign in';

describe('normalisePhone', () => {
  it('accepts the usual ways of writing a full Indian mobile number', () => {
    for (const input of ['9876543210', '+91 98765 43210', '098765-43210', '+919876543210']) {
      expect(normalisePhone(input), input).toBe('+919876543210');
    }
  });
  it('refuses partial or non-mobile numbers', () => {
    for (const input of ['543210', '98765', '1234567890', '+1 415 555 0100', 'abc']) {
      expect(normalisePhone(input), input).toBeNull();
    }
  });
});

describe('A-01 user search', () => {
  it('searches by the full number, shows the masked result and keeps the number out of the URL', async () => {
    const api = fakeApi({
      'GET /admin/me': me('viewer'),
      'POST /admin/users/search': {
        status: 200,
        body: {
          users: [
            {
              id: USER_ID,
              phoneMasked: '+91 ••••• ••210',
              nameInitials: 'AR',
              createdAt: '2026-12-01T05:00:00.000Z',
              status: 'active',
            },
          ],
        },
      },
    });
    const { history } = renderApp('/users');
    fireEvent.change(await screen.findByLabelText('Mobile number, user ID or invite code'), {
      target: { value: '98765 43210' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    const link = await screen.findByRole('link', { name: '+91 ••••• ••210' });
    expect(link.getAttribute('href')).toBe(`/users/${USER_ID}`);
    const search = api.calls.find((c) => c.path === '/admin/users/search')!;
    expect(search.method).toBe('POST');
    expect(search.body).toEqual({ phone: '+919876543210' });
    expect(search.search).toBe('');
    expect(history.location.href).not.toContain('98765');
  });

  it('says so when no user has the number', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'POST /admin/users/search': { status: 200, body: { users: [] } },
    });
    renderApp('/users');
    fireEvent.change(await screen.findByLabelText('Mobile number, user ID or invite code'), {
      target: { value: '9000000000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('No user with that number.')).toBeDefined();
  });

  it('refuses a partial number without calling the api', async () => {
    const api = fakeApi({ 'GET /admin/me': me('viewer') });
    renderApp('/users');
    const input = await screen.findByLabelText('Mobile number, user ID or invite code');
    fireEvent.change(input, { target: { value: '43210' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText(/Enter all 10 digits/)).toBeDefined();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(api.calls.filter((c) => c.path === '/admin/users/search')).toHaveLength(0);
  });

  it('searches by invite code in any case, and says so when no one has it', async () => {
    const api = fakeApi({
      'GET /admin/me': me('viewer'),
      'POST /admin/users/search': { status: 200, body: { users: [] } },
    });
    renderApp('/users');
    fireEvent.change(await screen.findByLabelText('Mobile number, user ID or invite code'), {
      target: { value: ' k7m2p9qa ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('No user with that invite code.')).toBeDefined();
    expect(api.writes()).toEqual([
      expect.objectContaining({ path: '/admin/users/search', body: { inviteCode: 'K7M2P9QA' } }),
    ]);
  });

  it('refuses something that is neither a number, a user ID nor an invite code', async () => {
    const api = fakeApi({ 'GET /admin/me': me('viewer') });
    renderApp('/users');
    fireEvent.change(await screen.findByLabelText('Mobile number, user ID or invite code'), {
      target: { value: 'asha rao' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText(/Enter all 10 digits/)).toBeDefined();
    expect(api.writes()).toHaveLength(0);
  });

  it('opens a user directly by ID', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
    });
    const { history } = renderApp('/users');
    fireEvent.change(await screen.findByLabelText('Mobile number, user ID or invite code'), {
      target: { value: USER_ID.toUpperCase() },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await screen.findByRole('heading', { name: 'User +91 ••••• ••210' });
    expect(history.location.pathname).toBe(`/users/${USER_ID}`);
  });
});

describe('A-02 user detail is role-aware', () => {
  it('shows a viewer masked values and no actions', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
    });
    renderApp(`/users/${USER_ID}`);
    expect(await screen.findByText('a•••@g•••.com')).toBeDefined();
    expect(screen.queryByRole('button', { name: /^Reveal/ })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Sessions & devices' }));
    expect(await screen.findByText('Devices')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Sign out everywhere' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Unlock OTP' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Coins' }));
    expect(await screen.findByText('70 coins')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Adjust coins' })).toBeNull();
  });

  it('lets support reveal and act on sessions, but not adjust coins', async () => {
    fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
    });
    renderApp(`/users/${USER_ID}?tab=devices`);
    expect(await screen.findByRole('button', { name: 'Sign out everywhere' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Unlock OTP' })).toBeDefined();
    fireEvent.click(screen.getByRole('tab', { name: 'Coins' }));
    await screen.findByText('70 coins');
    expect(screen.queryByRole('button', { name: 'Adjust coins' })).toBeNull();
  });

  it('moves between tabs with the arrow keys', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
    });
    renderApp(`/users/${USER_ID}`);
    const profile = await screen.findByRole('tab', { name: 'Profile' });
    expect(profile.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(profile, { key: 'ArrowRight' });
    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: 'Sessions & devices' }).getAttribute('aria-selected'),
      ).toBe('true'),
    );
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Sessions & devices' }));
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: 'Privacy requests' }).getAttribute('aria-selected'),
      ).toBe('true'),
    );
  });

  it('shows "Not found." for an unknown user', async () => {
    fakeApi({ 'GET /admin/me': me('viewer') });
    renderApp(`/users/${USER_ID}`);
    expect(await screen.findByText('Not found.')).toBeDefined();
  });
});

describe('A-03 reveal', () => {
  it('needs a note, sends the reason, and hides the values again after 5 minutes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'POST /admin/users/:id/reveal': { status: 200, body: { phone: '+919876543210' } },
    });
    renderApp(`/users/${USER_ID}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Reveal mobile number' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reveal mobile number' });
    const confirm = within(dialog).getByRole('button', { name: 'Reveal' });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(within(dialog).getByLabelText(/Note/), { target: { value: TICKET } });
    expect((confirm as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(confirm);

    expect(await screen.findByText('+919876543210')).toBeDefined();
    expect(screen.getByText('AR')).toBeDefined();
    expect(api.writes()).toEqual([
      expect.objectContaining({
        path: `/admin/users/${USER_ID}/reveal`,
        body: {
          field: 'phone',
          reasonCode: 'support_request',
          reason: `Support request: ${TICKET}`,
        },
      }),
    ]);

    await act(async () => {
      vi.advanceTimersByTime(REVEAL_MS + 1000);
    });
    await waitFor(() => expect(screen.queryByText('+919876543210')).toBeNull());
    expect(screen.getByText('+91 ••••• ••210')).toBeDefined();
  });

  it('hides at once on "Hide now", and shows an api refusal without revealing', async () => {
    fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'POST /admin/users/:id/reveal': {
        status: 403,
        body: { error: { code: 'forbidden', message: "You don't have access to this." } },
      },
    });
    renderApp(`/users/${USER_ID}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Reveal mobile number' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Note/), { target: { value: TICKET } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reveal' }));
    expect(await within(dialog).findByRole('alert')).toBeDefined();
    expect(within(dialog).getByText("You don't have access to this.")).toBeDefined();
    expect(screen.queryByText('+919876543210')).toBeNull();
  });
});

describe('A-03 reveal one field at a time', () => {
  it('reveals only the field clicked, with the reason code, and masks it again after 5 minutes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'POST /admin/users/:id/reveal': { status: 200, body: { email: 'asha.rao@gmail.com' } },
    });
    renderApp(`/users/${USER_ID}`);
    expect(await screen.findByRole('button', { name: 'Reveal name' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal email' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reveal email' });
    fireEvent.change(within(dialog).getByLabelText('Why is this needed?'), {
      target: { value: 'Fraud review' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Note/), { target: { value: TICKET } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reveal' }));

    expect(await screen.findByText('asha.rao@gmail.com')).toBeDefined();
    expect(screen.getByText('+91 ••••• ••210')).toBeDefined();
    expect(screen.getByText('AR')).toBeDefined();
    expect(api.writes()[0]?.body).toEqual({
      field: 'email',
      reasonCode: 'fraud_review',
      reason: `Fraud review: ${TICKET}`,
    });

    await act(async () => {
      vi.advanceTimersByTime(REVEAL_MS + 1000);
    });
    await waitFor(() => expect(screen.queryByText('asha.rao@gmail.com')).toBeNull());
    expect(screen.getByText('a•••@g•••.com')).toBeDefined();
  });
});

describe('A-04 sessions and OTP', () => {
  it('revokes with a reason and confirms', async () => {
    const api = fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'POST /admin/users/:id/sessions/revoke': { status: 204 },
    });
    renderApp(`/users/${USER_ID}?tab=devices`);
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out everywhere' }));
    const dialog = await screen.findByRole('dialog', { name: 'Sign out everywhere' });
    fireEvent.change(within(dialog).getByLabelText('Why is this needed?'), {
      target: { value: 'Fraud review' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Note/), { target: { value: 'Lost phone' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sign out everywhere' }));
    expect(
      await screen.findByText('Signed out on every device.', { selector: '.notice' }),
    ).toBeDefined();
    expect(api.writes()[0]).toMatchObject({
      path: `/admin/users/${USER_ID}/sessions/revoke`,
      body: { reason: 'Fraud review: Lost phone' },
    });
  });

  it('shows when OTP is locked and unlocks it', async () => {
    const api = fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/users/:id': {
        status: 200,
        body: userDetail({ otpLockedUntil: '2026-12-06T04:45:00.000Z' }),
      },
      'POST /admin/users/:id/otp/unlock': { status: 204 },
    });
    renderApp(`/users/${USER_ID}?tab=devices`);
    expect(await screen.findByText(/OTP locked until/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Unlock OTP' }));
    const dialog = await screen.findByRole('dialog', { name: 'Unlock OTP' });
    fireEvent.change(within(dialog).getByLabelText(/Note/), { target: { value: TICKET } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByText('OTP unlocked.', { selector: '.notice' })).toBeDefined();
    expect(api.writes()[0]?.path).toBe(`/admin/users/${USER_ID}/otp/unlock`);
  });
});

describe('A-06 coin adjustment (admin)', () => {
  it('previews the new balance, refuses to go below zero, and sends the reason code', async () => {
    const api = fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'POST /admin/coins/adjust': {
        status: 200,
        body: { ledgerEntryId: '0193a1b2-7c1a-7b3e-9f00-000000000001', coinBalance: 20 },
      },
    });
    renderApp(`/users/${USER_ID}?tab=coins`);
    fireEvent.click(await screen.findByRole('button', { name: 'Adjust coins' }));
    const dialog = await screen.findByRole('dialog', { name: 'Adjust coins' });
    const submit = within(dialog).getByRole('button', {
      name: 'Adjust coins',
    }) as HTMLButtonElement;

    fireEvent.click(within(dialog).getByLabelText('Remove'));
    fireEvent.change(within(dialog).getByLabelText('Coins'), { target: { value: '100' } });
    fireEvent.change(within(dialog).getByLabelText(/Note/), {
      target: { value: 'Duplicate award' },
    });
    expect(within(dialog).getByText(/below zero/)).toBeDefined();
    expect(submit.disabled).toBe(true);

    fireEvent.change(within(dialog).getByLabelText('Coins'), { target: { value: '50' } });
    fireEvent.change(within(dialog).getByLabelText('Why is this needed?'), {
      target: { value: 'Bug fix' },
    });
    expect(within(dialog).getByText('Balance: 70 → 20 coins')).toBeDefined();
    fireEvent.click(submit);
    expect(await screen.findByText(/New balance: 20/, { selector: '.notice' })).toBeDefined();
    expect(api.writes()[0]).toMatchObject({
      path: '/admin/coins/adjust',
      body: { userId: USER_ID, coins: -50, reason: 'Bug fix: Duplicate award' },
    });
  });
});
