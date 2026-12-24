import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StaffRole } from '../src/api/client';
import { keyboard } from './keyboard';
import { fakeApi, me, renderApp, USER_ID, userDetail } from './support';

/**
 * Every staff task in PRD §13 with a keyboard alone. Where the api can refuse, it refuses once:
 * the button pressed must still have the focus, so pressing it again is all it takes.
 */
const at = '2026-12-05T04:30:00.000Z';
const ID = '0193a1b2-0000-7000-8000-0000000000aa';
const page = (items: unknown[]) => ({ status: 200, body: { items, nextCursor: null } });

let kb: ReturnType<typeof keyboard>;
beforeEach(() => {
  kb = keyboard();
});
afterEach(() => kb.stop());

const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** The button in the open dialog, not the one that opened it. */
const inDialog = (name: string | RegExp) =>
  within(document.querySelector<HTMLElement>('dialog[open]')!).getByRole('button', { name });

/** Refuses the first call, then gives `reply`. It takes a moment, so the screen shows it is busy. */
function onceRefused(reply: { status: number; body?: unknown }) {
  let refused = false;
  return async () => {
    await new Promise((r) => setTimeout(r, 20));
    if (refused) return reply;
    refused = true;
    return { status: 400, body: { error: { code: 'invalid_request', message: 'Not now.' } } };
  };
}

/** Tabs to a submit button and presses it, is refused, and presses again without moving. */
async function submit(find: () => HTMLElement) {
  kb.tabTo(find());
  kb.press('Enter');
  await screen.findByText('Not now.');
  await kb.lands(find);
  kb.press('Enter');
}

function note() {
  kb.tabTo(screen.getByRole('textbox', { name: /^Note \(/ }));
  kb.type('Ticket 4821');
}

function open(role: StaffRole, path: string, routes: Parameters<typeof fakeApi>[0]) {
  const api = fakeApi({
    'GET /admin/me': me(role),
    'GET /admin/users/:id': { status: 200, body: userDetail() },
    ...routes,
  });
  return { api, ...renderApp(path) };
}

describe('finding and reading', () => {
  it('Skip to content is the first stop', async () => {
    open('viewer', '/users', {});
    await screen.findByRole('heading', { name: 'Find a user' });
    kb.press('Tab');
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Skip to content' }));
  });

  it('A-01: finds a member by number and opens them', async () => {
    const { history } = open('viewer', '/users', {
      'POST /admin/users/search': { status: 200, body: { users: [userDetail()] } },
    });
    kb.tabTo(await screen.findByRole('searchbox'));
    kb.type('98765 43210');
    kb.press('Enter');
    kb.tabTo(await screen.findByRole('link', { name: '+91 ••••• ••210' }));
    kb.press('Enter');
    await waitFor(() => expect(history.location.pathname).toBe(`/users/${USER_ID}`));
  });

  it('A-10: filters the audit log and exports it', async () => {
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }),
    );
    const { api, history } = open('admin', '/audit', {
      'GET /admin/audit': page([]),
      'GET /admin/audit/export': { status: 500 },
    });
    kb.tabTo(await screen.findByRole('combobox', { name: 'Action' }));
    kb.press('ArrowDown');
    kb.tabTo(button('Filter'));
    kb.press('Enter');
    await waitFor(() => expect(history.location.search).toContain('action='));
    kb.tabTo(button('Export CSV'));
    kb.press('Enter');
    await screen.findByText(/The export didn.t work/);
    await kb.lands(() => button('Export CSV'));
    kb.press('Enter');
    await waitFor(() =>
      expect(api.calls.filter((c) => c.path.endsWith('/export'))).toHaveLength(2),
    );
  });

  it('A-08: opens a key’s change history', async () => {
    open('viewer', '/config', {
      'GET /admin/config': { status: 200, body: config },
      'GET /admin/config/schema': { status: 200, body: { keys: [] } },
      'GET /admin/config/keys/:key/history': page([]),
    });
    kb.tabTo(await screen.findByText('Change history: plusEnabled'));
    kb.press('Enter');
    expect(await screen.findByText('No changes since the first version.')).toBeDefined();
  });
});

describe('a member', () => {
  const path = (tab: string) => `/users/${USER_ID}?tab=${tab}`;

  it('A-02: moves between tabs and into the one chosen', async () => {
    open('support', path('profile'), {});
    kb.tabTo(await screen.findByRole('tab', { name: 'Profile' }));
    kb.press('ArrowRight');
    await kb.lands(() => screen.getByRole('tab', { name: 'Sessions & devices' }));
    kb.press('Tab');
    expect(document.activeElement).toBe(screen.getByRole('tabpanel'));
    kb.press('Tab');
    expect(document.activeElement).toBe(button('Sign out everywhere'));
  });

  it('A-03: reveals a number and hides it', async () => {
    open('support', path('profile'), {
      'POST /admin/users/:id/reveal': onceRefused({
        status: 200,
        body: { phoneE164: '+919876543210', phone: '+919876543210' },
      }),
    });
    kb.tabTo(await screen.findByRole('button', { name: 'Reveal mobile number' }));
    kb.press('Enter');
    note();
    await submit(() => inDialog('Reveal'));
    await screen.findByText('+919876543210');
    await kb.lands(() => screen.getByRole('tabpanel'));
    kb.tabTo(button('Hide now'));
    kb.press('Enter');
    expect(screen.queryByText('+919876543210')).toBeNull();
    await kb.lands(() => screen.getByRole('tabpanel'));
  });

  it.each([
    [
      'Sign out everywhere',
      'Sign out everywhere',
      'sessions/revoke',
      'Signed out on every device.',
    ],
    ['Unlock OTP', 'Unlock', 'otp/unlock', 'OTP unlocked.'],
  ])('A-04: %s', async (opener, confirm, route, done) => {
    open('support', path('devices'), {
      [`POST /admin/users/:id/${route}`]: onceRefused({ status: 204 }),
    });
    kb.tabTo(await screen.findByRole('button', { name: opener }));
    kb.press('Enter');
    note();
    await submit(() => inDialog(confirm));
    await screen.findAllByText(done);
    await kb.lands(() => button(opener));
  });

  it('A-04: Escape leaves without doing it, back at the button', async () => {
    const { api } = open('support', path('devices'), {});
    kb.tabTo(await screen.findByRole('button', { name: 'Sign out everywhere' }));
    kb.press('Enter');
    note();
    kb.press('Escape');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await kb.lands(() => button('Sign out everywhere'));
    expect(api.writes()).toHaveLength(0);
  });

  it('consents: records a withdrawal, whose button then goes', async () => {
    let status = 'granted';
    const withdraw = onceRefused({ status: 204 });
    open('support', path('consents'), {
      'GET /admin/users/:id': () => ({
        status: 200,
        body: {
          ...userDetail(),
          consents: [{ type: 'analytics', status, updatedAt: at }],
        },
      }),
      'POST /admin/users/:id/consents/:type/withdraw': async () => {
        const reply = await withdraw();
        if (reply.status === 204) status = 'withdrawn';
        return reply;
      },
    });
    kb.tabTo(await screen.findByRole('button', { name: /^Record withdrawal/ }));
    kb.press('Enter');
    kb.tabTo(screen.getByRole('textbox', { name: 'Ticket or chat reference' }));
    kb.type('T-1');
    note();
    await submit(() => inDialog('Record withdrawal'));
    await screen.findByText('Withdrawn');
    await kb.lands(() => screen.getByRole('tabpanel'));
  });

  it('A-06: removes coins', async () => {
    const { api } = open('admin', path('coins'), {
      'GET /admin/users/:id/coins': page([]),
      'POST /admin/coins/adjust': onceRefused({ status: 200, body: { coinBalance: 65 } }),
    });
    kb.tabTo(await screen.findByRole('button', { name: 'Adjust coins' }));
    kb.press('Enter');
    kb.tabTo(screen.getByRole('radio', { name: 'Add' }));
    kb.press('ArrowDown');
    kb.tabTo(screen.getByRole('textbox', { name: 'Coins' }));
    kb.type('5');
    note();
    await submit(() => inDialog('Adjust coins'));
    await screen.findAllByText('Coins adjusted. New balance: 65.');
    expect(api.writes().at(-1)!.body).toMatchObject({ coins: -5 });
    await kb.lands(() => button('Adjust coins'));
  });
});

describe('the queues', () => {
  const request = {
    id: ID,
    userId: USER_ID,
    kind: 'export',
    status: 'queued',
    requestedAt: at,
    dueBy: '2026-12-08T04:30:00.000Z',
    completedAt: null,
    downloadExpiresAt: null,
  };

  it('A-05: filters, and adds a note, ready for the next one', async () => {
    const { api, history } = open('support', '/privacy-requests', {
      'GET /admin/privacy/requests': page([request]),
      'GET /admin/privacy/requests/:id/notes': page([]),
      'POST /admin/privacy/requests/:id/notes': onceRefused({
        status: 201,
        body: { id: ID, at, note: 'Checked' },
      }),
    });
    kb.tabTo(await screen.findByRole('combobox', { name: 'Show' }));
    kb.press('ArrowDown');
    await waitFor(() => expect(history.location.search).toContain('kind=export'));
    kb.tabTo(await screen.findByRole('button', { name: /^Notes on/ }));
    kb.press('Enter');
    const field = screen.getByRole('textbox', { name: 'Add a note' });
    kb.tabTo(field);
    kb.type('Checked');
    await submit(() => inDialog('Add note'));
    await waitFor(() => expect((field as HTMLTextAreaElement).value).toBe(''));
    await kb.lands(() => field);
    expect(api.writes()).toHaveLength(2);
    kb.tabTo(inDialog('Close'));
    kb.press('Enter');
    await kb.lands(() => button(/^Notes on/));
  });

  it('A-05: queues an overdue export again, which leaves the list', async () => {
    let waiting = true;
    const retry = onceRefused({ status: 200, body: request });
    open('support', '/privacy-requests?kind=export&status=processing', {
      'GET /admin/privacy/requests': () =>
        page(waiting ? [{ ...request, status: 'processing' }] : []),
      'POST /admin/privacy/requests/:id/retry': async () => {
        const reply = await retry();
        if (reply.status === 200) waiting = false;
        return reply;
      },
    });
    kb.tabTo(await screen.findByRole('button', { name: /^Retry/ }));
    kb.press('Enter');
    note();
    await submit(() => inDialog('Queue again'));
    await screen.findByText('No requests with this status.');
    await waitFor(() => expect(document.activeElement!.textContent).toBe('Export queued again.'));
  });

  it('A-07: approves one referral and goes on to the next', async () => {
    const referral = (id: string) => ({
      id,
      referrerId: USER_ID,
      friendId: ID,
      status: 'pending_review',
      flags: [],
      referrerMonthCount: 1,
      createdAt: at,
    });
    let items = [referral(ID), referral(USER_ID)];
    const decide = onceRefused({ status: 200, body: { status: 'rewarded' } });
    const { api } = open('support', '/referrals/review', {
      'GET /admin/referrals/review': () => page(items),
      'POST /admin/referrals/:id/decision': async () => {
        const reply = await decide();
        if (reply.status === 200) items = items.slice(1);
        return reply;
      },
    });
    kb.tabTo((await screen.findAllByRole('button', { name: 'Review' }))[0]!);
    kb.press('Enter');
    kb.tabTo(screen.getByRole('radio', { name: 'Reject' }));
    kb.press('ArrowUp');
    note();
    await submit(() => inDialog('Approve'));
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Review' })).toHaveLength(1));
    expect(api.writes().at(-1)!.body).toMatchObject({ decision: 'approve' });
    await waitFor(() => expect(document.activeElement!.textContent).toBe('Referral approved.'));
    kb.tabTo(button('Review'));
  });
});

const config = {
  version: 3,
  flags: { plusEnabled: false },
  values: { 'reminders.maxPerDay': 2 },
  minSupportedAppVersion: { android: '1.0.0', ios: '1.0.0' },
  publishedAt: at,
  publishedBy: 'admin@paisaroll.com',
};

describe('config, content and staff', () => {
  it('A-08: changes a flag and a value, reviews and publishes', async () => {
    const { api } = open('admin', '/config', {
      'GET /admin/config': { status: 200, body: config },
      'GET /admin/config/schema': { status: 200, body: { keys: [] } },
      'GET /admin/config/keys/:key/history': page([]),
      'PUT /admin/config': onceRefused({ status: 200, body: { ...config, version: 4 } }),
    });
    kb.tabTo(await screen.findByRole('button', { name: 'Edit' }));
    kb.press('Enter');
    await kb.lands(() => screen.getByRole('checkbox', { name: 'plusEnabled' }));
    kb.press(' ');
    kb.tabTo(screen.getByRole('textbox', { name: 'reminders.maxPerDay' }));
    kb.type('1');
    kb.tabTo(button('Review 2 changes'));
    kb.press('Enter');
    await kb.lands(() => screen.getByRole('heading', { name: 'Review changes' }));
    note();
    await submit(() => button('Publish version 4'));
    await kb.lands(() => button('Edit'));
    expect(api.writes().at(-1)!.body).toMatchObject({
      flags: { plusEnabled: true },
      values: { 'reminders.maxPerDay': 21 },
    });
  });

  const item = (over: object = {}) => ({
    key: 'faq.coins.cash',
    locale: 'en',
    kind: 'faq',
    body: 'Coins have no cash value.',
    version: 2,
    status: 'draft',
    updatedAt: at,
    updatedBy: 'support@paisaroll.com',
    publishedAt: null,
    publishedBy: null,
    legalSignoffOn: null,
    ...over,
  });
  const content = (over: Parameters<typeof fakeApi>[0]) =>
    open('admin', '/content', {
      'GET /admin/content': page([item()]),
      'GET /admin/content/:key/versions': page([item(), item({ version: 1, status: 'retired' })]),
      ...over,
    });
  const openItem = async () => {
    kb.tabTo(await screen.findByRole('button', { name: 'faq.coins.cash' }));
    kb.press('Enter');
    await screen.findByRole('button', { name: 'Roll back to version 1' });
  };

  it('A-09: saves a draft', async () => {
    content({
      'PUT /admin/content/:key': onceRefused({ status: 200, body: item({ version: 3 }) }),
    });
    await openItem();
    kb.tabTo(screen.getByRole('textbox', { name: 'Text' }));
    kb.type(' Ever.');
    await submit(() => inDialog('Save as version 3'));
    await screen.findAllByText('Saved faq.coins.cash as version 3.');
    await kb.lands(() => button('faq.coins.cash'));
  });

  it('A-09: publishes a draft', async () => {
    content({
      'POST /admin/content/:key/publish': onceRefused({
        status: 200,
        body: item({ status: 'published' }),
      }),
    });
    await openItem();
    note();
    await submit(() => inDialog('Publish version 2'));
    await screen.findAllByText('Published faq.coins.cash version 2.');
    await kb.lands(() => button('faq.coins.cash'));
  });

  it('A-09: rolls back', async () => {
    content({
      'GET /admin/content': page([item({ status: 'published' })]),
      'POST /admin/content/:key/rollback': onceRefused({
        status: 200,
        body: item({ version: 3, status: 'published' }),
      }),
    });
    await openItem();
    kb.tabTo(inDialog('Roll back to version 1'));
    kb.press('Enter');
    const form = await screen.findByRole('form', { name: 'Roll back to version 1' });
    await kb.lands(() => form);
    kb.tabTo(within(form).getByRole('textbox', { name: /^Note/ }));
    kb.type('Ticket 4821');
    await submit(() => within(form).getByRole('button', { name: 'Roll back to version 1' }));
    await screen.findAllByText('Rolled back faq.coins.cash: version 3 is live with older text.');
    await kb.lands(() => button('faq.coins.cash'));
  });

  const staff = {
    id: ID,
    email: 'asha@paisaroll.com',
    role: 'viewer',
    active: true,
    signedIn: true,
    createdAt: at,
    createdBy: 'admin@paisaroll.com',
  };

  it('A-11: adds a staff member, ready for the next one', async () => {
    const { api } = open('admin', '/staff', {
      'GET /admin/staff': page([staff]),
      'POST /admin/staff': onceRefused({ status: 201, body: staff }),
    });
    const email = await screen.findByRole('textbox', { name: 'Google account email' });
    kb.tabTo(email);
    kb.type('asha@paisaroll.com');
    kb.tabTo(screen.getByRole('combobox', { name: 'Role' }));
    kb.press('ArrowDown');
    note();
    await submit(() => button('Add staff member'));
    await screen.findAllByText('Added asha@paisaroll.com as Viewer.');
    await kb.lands(() => email);
    expect(api.writes().at(-1)!.body).toMatchObject({ role: 'support' });
  });

  it('A-11: changes a role and switches someone off', async () => {
    const { api } = open('admin', '/staff', {
      'GET /admin/staff': page([staff]),
      'PATCH /admin/staff/:id': onceRefused({ status: 200, body: staff }),
    });
    kb.tabTo(await screen.findByRole('button', { name: 'Change asha@paisaroll.com' }));
    kb.press('Enter');
    const dialog = within(document.querySelector<HTMLElement>('dialog[open]')!);
    kb.tabTo(dialog.getByRole('combobox', { name: 'Role' }));
    kb.press('ArrowDown');
    kb.tabTo(dialog.getByRole('checkbox', { name: 'Can use the console' }));
    kb.press(' ');
    kb.tabTo(dialog.getByRole('textbox', { name: /^Note/ }));
    kb.type('Ticket 4821');
    await submit(() => inDialog('Save'));
    await screen.findAllByText('Saved changes to asha@paisaroll.com.');
    expect(api.writes().at(-1)!.body).toMatchObject({ role: 'support', active: false });
    await kb.lands(() => button('Change asha@paisaroll.com'));
  });
});
