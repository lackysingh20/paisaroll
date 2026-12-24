import { readFileSync } from 'node:fs';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeApi, ME_ID, me, renderApp, USER_ID, userDetail } from './support';

/**
 * Keyboard and screen-reader basics on every admin page (accessibility.md): each control can be
 * reached and has a name, each table has a caption and column headers, an error is tied to its
 * field, and focus is never dropped when a view changes under it. Queries are by role throughout.
 */
const at = '2026-12-05T04:30:00.000Z';
const page = <T,>(items: T[]) => ({ status: 200, body: { items, nextCursor: null } });
const ok = (body: unknown) => ({ status: 200, body });

const content = {
  key: 'legal.not_adviser',
  locale: 'en',
  kind: 'legal',
  body: 'Not a bank, NBFC or SEBI-registered adviser.',
  version: 3,
  status: 'draft',
  updatedAt: at,
  updatedBy: 'support@paisaroll.com',
  publishedAt: null,
  publishedBy: null,
  legalSignoffOn: null,
};
const request = {
  id: '0193a1b2-0000-7000-8000-000000000001',
  userId: USER_ID,
  kind: 'export',
  status: 'queued',
  requestedAt: '2026-12-01T04:30:00.000Z',
  dueBy: '2026-12-04T04:30:00.000Z',
  completedAt: null,
  downloadExpiresAt: null,
};

/** An admin with something on every page, so every table, control and dialog can show. */
const routes: Parameters<typeof fakeApi>[0] = {
  'GET /admin/me': me('admin'),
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
  'GET /admin/users/:id': ok(
    userDetail({
      consents: [{ type: 'marketing', status: 'granted', updatedAt: at }],
      privacyRequests: [{ id: request.id, kind: 'export', status: 'queued', requestedAt: at }],
    }),
  ),
  'GET /admin/users/:id/coins': page([
    {
      id: '0193a1b2-0000-7000-8000-0000000000c1',
      type: 'earn',
      reason: 'first_goal',
      coins: 20,
      on: '2026-12-03',
      expiresOn: '2027-12-03',
      detail: null,
      actor: 'system',
      createdAt: at,
    },
  ]),
  'GET /admin/users/:id/referrals': ok({
    items: [
      {
        id: '0193a1b2-0000-7000-8000-0000000000b1',
        side: 'referrer',
        status: 'joined',
        flags: [],
        createdAt: at,
      },
    ],
  }),
  'GET /admin/users/:id/notifications': page([
    {
      id: '0193a1b2-0000-7000-8000-0000000000a1',
      kind: 'N01',
      channel: 'push',
      status: 'sent',
      skipReason: null,
      scheduledFor: at,
      sentAt: at,
    },
  ]),
  'GET /admin/users/:id/tracker': ok({
    cycleStart: '2026-12-01',
    cycleEnd: '2026-12-31',
    balanceUpdatedAt: at,
    balanceOutdated: null,
    streak: { current: 3, best: 9 },
    lastEntryOn: '2026-12-05',
    entryCounts: { total: 40, last30Days: 21 },
    lastSyncAt: at,
  }),
  'POST /admin/users/:id/reveal': ok({ phone: '+919876543210' }),
  'GET /admin/privacy/requests': page([request]),
  'GET /admin/privacy/requests/:id/notes': ok({ items: [] }),
  'GET /admin/referrals/review': page([
    {
      id: '0193a1b2-0000-7000-8000-0000000000aa',
      referrerId: USER_ID,
      friendId: '0193a1b2-0000-7000-8000-0000000000bb',
      status: 'pending_review',
      flags: ['repeat_device'],
      referrerMonthCount: 1,
      createdAt: at,
    },
  ]),
  'GET /admin/config': ok({
    version: 3,
    flags: { plusEnabled: false },
    values: { 'reminders.maxPerDay': 2, sync_epoch: 1 },
    minSupportedAppVersion: { android: '1.0.0', ios: '1.0.0' },
    publishedAt: at,
    publishedBy: 'admin@paisaroll.com',
  }),
  'GET /admin/content': page([content]),
  'GET /admin/content/:key/versions': page([
    content,
    { ...content, version: 1, status: 'retired', body: 'Old text.' },
  ]),
  'GET /admin/audit': page([
    {
      id: '0193a1b2-0000-7000-8000-0000000000cc',
      at,
      actorType: 'staff',
      actor: ME_ID,
      action: 'user.reveal',
      targetUserId: USER_ID,
      reason: 'Support request: Ticket 4821',
    },
  ]),
  'GET /admin/staff': ok({
    items: [
      {
        id: '0193a1b2-0000-7000-8000-0000000000e1',
        email: 'meera@paisaroll.com',
        role: 'viewer',
        active: true,
        signedIn: true,
        createdAt: at,
        createdBy: 'admin@paisaroll.com',
      },
    ],
  }),
};

const CONTROLS = [
  'button',
  'link',
  'textbox',
  'searchbox',
  'combobox',
  'checkbox',
  'radio',
  'tab',
] as const;

/** Every control in `root` has a name and is a native, focusable element; every table is labelled. */
function checkBasics(root: HTMLElement) {
  const inside = within(root);
  for (const role of CONTROLS) {
    expect(inside.queryAllByRole(role, { name: /^\s*$/ }), `${role} without a name`).toEqual([]);
    for (const el of inside.queryAllByRole(role)) {
      expect(['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA']).toContain(el.tagName);
      expect(el.tabIndex, `${el.outerHTML} tab order`).toBeLessThanOrEqual(0);
      if (role !== 'tab') expect(el.tabIndex, `${el.outerHTML} can be reached`).toBe(0);
    }
  }
  // Date fields have no role of their own, and a label must point at something that can take one.
  for (const input of root.querySelectorAll('input, select, textarea')) {
    expect((input as HTMLInputElement).labels?.length, input.outerHTML).toBeGreaterThan(0);
  }
  for (const label of root.querySelectorAll('label')) {
    expect(label.control, `${label.outerHTML} labels a control`).not.toBeNull();
  }
  for (const el of root.querySelectorAll('[aria-describedby], [aria-labelledby]')) {
    for (const attr of ['aria-describedby', 'aria-labelledby']) {
      for (const id of (el.getAttribute(attr) ?? '').split(' ').filter(Boolean)) {
        expect(document.getElementById(id), `${attr}="${id}"`).not.toBeNull();
      }
    }
  }
  for (const table of inside.queryAllByRole('table')) {
    expect(table.querySelector('caption')?.textContent, 'table caption').toBeTruthy();
    const headers = within(table).getAllByRole('columnheader');
    for (const th of headers) {
      expect(th.getAttribute('scope')).toBe('col');
      expect(th.textContent).toBeTruthy();
    }
    for (const row of within(table).getAllByRole('row').slice(1)) {
      expect(within(row).getAllByRole('cell')).toHaveLength(headers.length);
    }
  }
}

const user = `/users/${USER_ID}`;
const pages: [name: string, path: string, loaded: RegExp][] = [
  ['A-01 user search', '/users', /^Find a user$/],
  ['A-02 profile', user, /^Mobile$/],
  ['A-02 devices', `${user}?tab=devices`, /^OTP/],
  ['A-02 consents', `${user}?tab=consents`, /^Marketing$/],
  ['A-02 tracker', `${user}?tab=tracker`, /^Current cycle$/],
  ['A-02 coins', `${user}?tab=coins`, /^First goal$/],
  ['A-02 referrals', `${user}?tab=referrals`, /^Invited a friend$/],
  ['A-02 notifications', `${user}?tab=notifications`, /^N01$/],
  ['A-02 privacy requests', `${user}?tab=privacy`, /^Export and deletion requests$/],
  ['A-05 privacy queue', '/privacy-requests', /^Overdue by/],
  ['A-07 referral review', '/referrals/review', /^Device seen before$/],
  ['A-08 config', '/config', /^Version 3, published/],
  ['A-09 content', '/content', /^legal\.not_adviser$/],
  ['A-10 audit log', '/audit', /^Support request: Ticket 4821$/],
  ['A-11 staff', '/staff', /^meera@paisaroll\.com$/],
];

describe('every page: names, labels, table headers and tab order', () => {
  it.each(pages)('%s', async (_name, path, loaded) => {
    fakeApi(routes);
    renderApp(path);
    await screen.findByText(loaded);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeDefined();
    expect(screen.getByRole('main')).toBeDefined();
    // The first stop is the way past the navigation, and it lands on something focusable.
    const first = screen.getAllByRole('link')[0]!;
    expect(first.textContent).toBe('Skip to content');
    expect(document.querySelector(first.getAttribute('href')!)?.getAttribute('tabindex')).toBe(
      '-1',
    );
    checkBasics(document.body);
  });

  it('A-01 results', async () => {
    fakeApi(routes);
    renderApp('/users');
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await screen.findByRole('table');
    checkBasics(document.body);
  });

  it('A-08 editor and review', async () => {
    fakeApi(routes);
    renderApp('/config');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    checkBasics(document.body);
    fireEvent.click(screen.getByRole('checkbox', { name: 'plusEnabled' }));
    fireEvent.click(screen.getByRole('button', { name: 'Review 1 change' }));
    checkBasics(document.body);
  });
});

describe('every dialog: a name, and the same basics', () => {
  it.each([
    [user, 'Reveal mobile number', 'Reveal mobile number'],
    [`${user}?tab=devices`, 'Sign out everywhere', 'Sign out everywhere'],
    [`${user}?tab=devices`, 'Unlock OTP', 'Unlock OTP'],
    [`${user}?tab=consents`, 'Record withdrawal: Marketing', 'Record withdrawal: Marketing'],
    [`${user}?tab=coins`, 'Adjust coins', 'Adjust coins'],
    ['/privacy-requests', 'Notes on Data export 0193a1b2', 'Notes: Data export'],
    ['/privacy-requests', 'Retry Data export 0193a1b2', 'Retry data export'],
    ['/referrals/review', 'Review', 'Review referral'],
    ['/content', 'legal.not_adviser', 'legal.not_adviser'],
    ['/staff', 'Change meera@paisaroll.com', 'Change meera@paisaroll.com'],
  ])('%s → %s', async (path, opener, title) => {
    fakeApi(routes);
    renderApp(path);
    fireEvent.click(await screen.findByRole('button', { name: opener }));
    checkBasics(await screen.findByRole('dialog', { name: title }));
  });
});

/** The text a field is described by, as a screen reader would read it. */
const description = (el: HTMLElement) =>
  (el.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent)
    .join(' ');

describe('an error is tied to its field, and a refused submit goes to it', () => {
  it('A-01: a partial number', async () => {
    fakeApi(routes);
    renderApp('/users');
    const field = await screen.findByRole('searchbox');
    fireEvent.change(field, { target: { value: '43210' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(description(field)).toContain('Enter all 10 digits');
    expect(document.activeElement).toBe(field);
  });

  it('A-10: a user ID that isn’t one', async () => {
    fakeApi(routes);
    renderApp('/audit');
    const field = await screen.findByRole('textbox', { name: 'User ID' });
    expect(description(field)).toBe('');
    fireEvent.change(field, { target: { value: 'not-a-uuid' } });
    expect(description(field)).toContain('A user ID looks like');
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    expect(document.activeElement).toBe(field);
  });

  it('A-10: an end date before the start date', async () => {
    fakeApi(routes);
    renderApp('/audit');
    const to = await screen.findByLabelText('To (IST)');
    fireEvent.change(screen.getByLabelText('From (IST)'), { target: { value: '2026-12-03' } });
    fireEvent.change(to, { target: { value: '2026-12-01' } });
    expect(description(to)).toContain('The end date is before the start date.');
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    expect(document.activeElement).toBe(to);
  });

  it('A-08: a value of the wrong type, and a version of the wrong shape', async () => {
    fakeApi(routes);
    renderApp('/config');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    for (const name of ['reminders.maxPerDay', 'Android']) {
      const field = screen.getByRole('textbox', { name });
      expect(description(field)).not.toContain('Check these values');
      fireEvent.change(field, { target: { value: 'two' } });
      expect(description(field)).toContain('Check these values');
    }
  });
});

describe('focus is never dropped when a view changes', () => {
  const focused = () => document.activeElement as HTMLElement;

  it('A-08: Edit, Review, Back to editing and Cancel each move it to the new view', async () => {
    fakeApi(routes);
    renderApp('/config');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(focused()).toBe(screen.getByRole('checkbox', { name: 'plusEnabled' }));

    fireEvent.click(focused());
    fireEvent.click(screen.getByRole('button', { name: 'Review 1 change' }));
    expect(focused()).toBe(screen.getByRole('heading', { name: 'Review changes' }));

    fireEvent.click(screen.getByRole('button', { name: 'Back to editing' }));
    expect(focused()).toBe(screen.getByRole('checkbox', { name: 'plusEnabled' }));

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(focused()).toBe(screen.getByRole('button', { name: 'Edit' }));
  });

  it('A-08: opening the page doesn’t move it', async () => {
    fakeApi(routes);
    renderApp('/config');
    await screen.findByRole('button', { name: 'Edit' });
    expect(focused()).toBe(document.body);
  });

  it('A-09: the roll-back form takes it, and Cancel gives it back', async () => {
    fakeApi(routes);
    renderApp('/content');
    fireEvent.click(await screen.findByRole('button', { name: 'legal.not_adviser' }));
    const dialog = await screen.findByRole('dialog', { name: 'legal.not_adviser' });
    const opener = await within(dialog).findByRole('button', { name: 'Roll back to version 1' });
    fireEvent.click(opener);
    const form = within(dialog).getByRole('form', { name: 'Roll back to version 1' });
    expect(focused()).toBe(form);
    fireEvent.click(within(form).getByRole('button', { name: 'Cancel' }));
    expect(focused()).toBe(opener);
  });

  it('A-03: after a reveal and after Hide now, it is on the tab’s panel', async () => {
    fakeApi(routes);
    renderApp(user);
    const reveal = await screen.findByRole('button', { name: 'Reveal mobile number' });
    reveal.focus();
    fireEvent.click(reveal);
    const dialog = await screen.findByRole('dialog', { name: 'Reveal mobile number' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /^Note/ }), {
      target: { value: 'Ticket 4821' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reveal' }));
    await screen.findByText('+919876543210');
    const panel = screen.getByRole('tabpanel');
    await waitFor(() => expect(focused()).toBe(panel));
    fireEvent.click(screen.getByRole('button', { name: 'Hide now' }));
    expect(focused()).toBe(panel);
  });

  it('A-02: the arrow keys, Home and End move between tabs, and only one is a tab stop', async () => {
    fakeApi(routes);
    renderApp(user);
    const tab = (name: string) => screen.getByRole('tab', { name });
    fireEvent.keyDown(await screen.findByRole('tab', { name: 'Profile' }), { key: 'ArrowRight' });
    await waitFor(() => expect(focused()).toBe(tab('Sessions & devices')));
    fireEvent.keyDown(focused(), { key: 'End' });
    await waitFor(() => expect(focused()).toBe(tab('Privacy requests')));
    fireEvent.keyDown(focused(), { key: 'Home' });
    await waitFor(() => expect(tab('Profile').getAttribute('aria-selected')).toBe('true'));
    expect(focused()).toBe(tab('Profile'));
    expect(screen.getAllByRole('tab').filter((t) => t.tabIndex === 0)).toEqual([tab('Profile')]);
    expect(screen.getByRole('tabpanel', { name: 'Profile' })).toBeDefined();
  });
});

describe('visible focus (accessibility.md)', () => {
  it('has one outline for everything, removed only for the skip link’s target', () => {
    const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toMatch(/(^|\n):focus-visible \{\s*outline: 3px solid var\(--c-primary\);/);
    const removed = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, , body]) => /outline:\s*(none|0)\b/.test(body!))
      .map(([, selector]) => selector!.trim());
    expect(removed).toEqual(['main:focus']);
  });
});
