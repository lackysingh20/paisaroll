import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { diffConfig, isLockedKey } from '../src/screens/Config';
import { fakeApi, me, renderApp, USER_ID } from './support';

const HOUR = 3_600_000;
const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();
const page = <T,>(items: T[], nextCursor: string | null = null) => ({
  status: 200,
  body: { items, nextCursor },
});

describe('A-05 privacy queue', () => {
  it('shows a timer against each limit, filters by kind and loads the next page', async () => {
    const api = fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/privacy/requests': (req) => {
        const q = new URLSearchParams(req.search);
        if (q.get('cursor') === 'p2') {
          return page([
            {
              id: '0193a1b2-0000-7000-8000-000000000003',
              userId: USER_ID,
              kind: 'delete',
              status: 'scheduled',
              requestedAt: iso(-2 * 24 * HOUR),
              dueBy: iso(28 * 24 * HOUR),
            },
          ]);
        }
        return page(
          [
            {
              id: '0193a1b2-0000-7000-8000-000000000001',
              userId: USER_ID,
              kind: 'export',
              status: 'queued',
              requestedAt: iso(-75 * HOUR),
              dueBy: iso(-3 * HOUR - 60_000),
            },
            {
              id: '0193a1b2-0000-7000-8000-000000000002',
              userId: USER_ID,
              kind: 'export',
              status: 'completed',
              requestedAt: iso(-10 * HOUR),
              dueBy: iso(62 * HOUR),
            },
          ],
          'p2',
        );
      },
    });
    const { history } = renderApp('/privacy-requests');
    expect(await screen.findByText('Overdue by 3 h')).toBeDefined();
    // A finished request has no timer.
    expect(screen.queryByText(/Due in 2 d/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('Due in 27 d 23 h')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Show'), { target: { value: 'delete' } });
    await waitFor(() => expect(history.location.search).toBe('?kind=delete'));
    await waitFor(() =>
      expect(api.calls.some((c) => new URLSearchParams(c.search).get('kind') === 'delete')).toBe(
        true,
      ),
    );
  });

  it('lists open requests by default and reaches finished ones through Status', async () => {
    const api = fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/privacy/requests': (req) =>
        new URLSearchParams(req.search).get('status') === 'ready'
          ? page([
              {
                id: '0193a1b2-0000-7000-8000-000000000004',
                userId: USER_ID,
                kind: 'export',
                status: 'ready',
                requestedAt: iso(-10 * HOUR),
                dueBy: iso(62 * HOUR),
              },
            ])
          : page([]),
    });
    const { history } = renderApp('/privacy-requests?kind=export');
    expect(await screen.findByText('No requests waiting.')).toBeDefined();
    expect(new URLSearchParams(api.calls.at(-1)!.search).has('status')).toBe(false);

    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'ready' } });
    await waitFor(() => {
      const q = new URLSearchParams(history.location.search);
      expect([q.get('kind'), q.get('status')]).toEqual(['export', 'ready']);
    });
    expect(await screen.findByRole('cell', { name: 'Ready' })).toBeDefined();
    // A ready export met its 72-hour limit, so it has no timer.
    expect(screen.queryByText(/Due in/)).toBeNull();
  });
});

describe('A-07 referral review', () => {
  const item = {
    id: '0193a1b2-0000-7000-8000-0000000000aa',
    referrerId: USER_ID,
    friendId: '0193a1b2-0000-7000-8000-0000000000bb',
    status: 'pending_review',
    flags: ['repeat_device', 'attestation_failed'],
    referrerMonthCount: 3,
    createdAt: iso(-HOUR),
  };

  it('shows the signals as plain labels and gives a viewer no decision', async () => {
    fakeApi({ 'GET /admin/me': me('viewer'), 'GET /admin/referrals/review': page([item]) });
    renderApp('/referrals/review');
    expect(await screen.findByText('Device seen before')).toBeDefined();
    expect(screen.getByText('Device check failed')).toBeDefined();
    // The monthly count signal (PRD §13.7): the referrer's rewards so far this month.
    expect(screen.getByRole('columnheader', { name: 'Rewarded this month' })).toBeDefined();
    expect(screen.getByRole('cell', { name: '3' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Review' })).toBeNull();
  });

  it('says plainly when the referral was already decided', async () => {
    fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/referrals/review': page([item]),
      'POST /admin/referrals/:id/decision': {
        status: 409,
        body: {
          error: {
            code: 'referral_not_pending',
            message: 'This referral was already decided. Reload to see it.',
          },
        },
      },
    });
    renderApp('/referrals/review');
    fireEvent.click(await screen.findByRole('button', { name: 'Review' }));
    const dialog = await screen.findByRole('dialog', { name: 'Review referral' });
    fireEvent.change(within(dialog).getByLabelText(/Note/), {
      target: { value: 'Checked by hand' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
    expect(
      await within(dialog).findByText('This referral was already decided. Reload to see it.'),
    ).toBeDefined();
  });

  it('lets support reject with a reason', async () => {
    const api = fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/referrals/review': page([item]),
      'POST /admin/referrals/:id/decision': {
        status: 200,
        body: { ...item, status: 'rejected' },
      },
    });
    renderApp('/referrals/review');
    fireEvent.click(await screen.findByRole('button', { name: 'Review' }));
    const dialog = await screen.findByRole('dialog', { name: 'Review referral' });
    const reject = within(dialog).getByRole('button', { name: 'Reject' }) as HTMLButtonElement;
    expect(reject.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText(/Note/), {
      target: { value: 'Same device as referrer' },
    });
    fireEvent.click(reject);
    expect(await screen.findByText('Referral rejected.', { selector: '.notice' })).toBeDefined();
    expect(api.writes()[0]).toMatchObject({
      path: `/admin/referrals/${item.id}/decision`,
      body: { decision: 'reject', reason: 'Fraud review: Same device as referrer' },
    });
  });
});

describe('A-10 audit log', () => {
  it('lists entries with plain action names and filters by user through the URL', async () => {
    const api = fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/audit': page([
        {
          id: '0193a1b2-0000-7000-8000-0000000000cc',
          at: iso(-HOUR),
          actorType: 'staff',
          actor: '0193a1b2-0000-7000-8000-0000000000dd',
          action: 'user.reveal',
          targetUserId: USER_ID,
          reason: 'Support request: Ticket 4821',
        },
      ]),
    });
    const { history } = renderApp('/audit');
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Revealed contact details')).toBeDefined();
    expect(within(table).getByText('Support request: Ticket 4821')).toBeDefined();

    fireEvent.change(screen.getByLabelText('User ID'), { target: { value: 'not-a-uuid' } });
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    expect(screen.getByText(/A user ID looks like/)).toBeDefined();
    expect(history.location.search).toBe('');

    fireEvent.change(screen.getByLabelText('User ID'), { target: { value: USER_ID } });
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    await waitFor(() =>
      expect(new URLSearchParams(history.location.search).get('targetUserId')).toBe(USER_ID),
    );
    await waitFor(() =>
      expect(
        api.calls.some((c) => new URLSearchParams(c.search).get('targetUserId') === USER_ID),
      ).toBe(true),
    );
  });
});

describe('A-10 audit filters and export (CC-1 E)', () => {
  it('sends action and IST days as the contract filters, both days included', async () => {
    const api = fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/audit': page([]),
    });
    const { history } = renderApp('/audit');
    await screen.findByText('No entries.');

    fireEvent.change(screen.getByLabelText('Action'), { target: { value: 'user.reveal' } });
    fireEvent.change(screen.getByLabelText('From (IST)'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('To (IST)'), { target: { value: '2026-12-03' } });
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));

    await waitFor(() => {
      const url = new URLSearchParams(history.location.search);
      expect([url.get('action'), url.get('from'), url.get('to')]).toEqual([
        'user.reveal',
        '2026-12-01',
        '2026-12-03',
      ]);
    });
    await waitFor(() => {
      const q = new URLSearchParams(api.calls.at(-1)!.search);
      expect(api.calls.at(-1)!.path).toBe('/admin/audit');
      expect([q.get('action'), q.get('from'), q.get('to')]).toEqual([
        'user.reveal',
        '2026-11-30T18:30:00.000Z',
        '2026-12-03T18:30:00.000Z',
      ]);
    });
  });

  it('refuses an end date before the start date', async () => {
    fakeApi({ 'GET /admin/me': me('viewer'), 'GET /admin/audit': page([]) });
    const { history } = renderApp('/audit');
    await screen.findByText('No entries.');
    fireEvent.change(screen.getByLabelText('From (IST)'), { target: { value: '2026-12-03' } });
    fireEvent.change(screen.getByLabelText('To (IST)'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    expect(screen.getByText('The end date is before the start date.')).toBeDefined();
    expect(history.location.search).toBe('');
  });

  it('shows the export to admins only', async () => {
    fakeApi({ 'GET /admin/me': me('support'), 'GET /admin/audit': page([]) });
    renderApp('/audit');
    await screen.findByText('No entries.');
    expect(screen.queryByRole('button', { name: 'Export CSV' })).toBeNull();
  });

  it('downloads the export with the filters in the URL', async () => {
    const api = fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/audit': page([]),
      'GET /admin/audit/export': { status: 200, body: 'id,at,actor_type,actor,action' },
    });
    const createObjectURL = vi.fn(() => 'blob:audit');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    renderApp('/audit?action=user.reveal');
    fireEvent.click(await screen.findByRole('button', { name: 'Export CSV' }));

    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    const exported = api.calls.find((c) => c.path === '/admin/audit/export')!;
    expect(new URLSearchParams(exported.search).get('action')).toBe('user.reveal');
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:audit');
    click.mockRestore();
  });

  it('says so when the export fails', async () => {
    fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/audit': page([]),
      'GET /admin/audit/export': {
        status: 503,
        body: { error: { code: 'unavailable', message: 'Down.' } },
      },
    });
    renderApp('/audit');
    fireEvent.click(await screen.findByRole('button', { name: 'Export CSV' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/didn.t work/);
  });
});

const live = {
  version: 3,
  flags: { plusEnabled: false, partnerProductsEnabled: false },
  values: {
    'consent.terms_privacy.version': '1.0',
    sync_epoch: 1,
    'reminders.maxPerDay': 2,
  },
  minSupportedAppVersion: { android: '1.0.0', ios: '1.0.0' },
  publishedAt: iso(-24 * HOUR),
  publishedBy: 'admin@paisaroll.com',
};

describe('A-08 config', () => {
  it('locks consent notice versions and the sync epoch (PROPOSED)', () => {
    expect(isLockedKey('consent.marketing.version')).toBe(true);
    expect(isLockedKey('sync_epoch')).toBe(true);
    expect(isLockedKey('reminders.maxPerDay')).toBe(false);
  });

  it('diffs in each key’s own type and flags bad values', () => {
    const draft = {
      flags: { plusEnabled: true, partnerProductsEnabled: false },
      values: {
        'consent.terms_privacy.version': '1.0',
        sync_epoch: '1',
        'reminders.maxPerDay': '3',
      },
      android: '1.2.0',
      ios: '1.0',
    };
    expect(diffConfig(live, draft)).toEqual({
      changes: [
        { key: 'plusEnabled', from: 'false', to: 'true' },
        { key: 'reminders.maxPerDay', from: '2', to: '3' },
        { key: 'minSupportedAppVersion.android', from: '1.0.0', to: '1.2.0' },
      ],
      invalid: ['minSupportedAppVersion.ios'],
    });
    expect(
      diffConfig(live, { ...draft, values: { ...draft.values, 'reminders.maxPerDay': 'two' } })
        .invalid,
    ).toContain('reminders.maxPerDay');
  });

  it('gives a viewer the tables and no Edit', async () => {
    fakeApi({ 'GET /admin/me': me('viewer'), 'GET /admin/config': { status: 200, body: live } });
    renderApp('/config');
    expect(await screen.findByText(/Version 3, published/)).toBeDefined();
    expect(screen.getAllByText('Locked')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('lets an admin publish after reviewing the diff, with the base version and a reason', async () => {
    const api = fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/config': { status: 200, body: live },
      'PUT /admin/config': (req) => ({
        status: 200,
        body: { ...live, ...(req.body as object), version: 4 },
      }),
    });
    renderApp('/config');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    // Locked keys have no input.
    expect(screen.queryByRole('textbox', { name: 'sync_epoch' })).toBeNull();
    const review = screen.getByRole('button', { name: /Review 0 changes/ }) as HTMLButtonElement;
    expect(review.disabled).toBe(true);

    fireEvent.click(screen.getByRole('checkbox', { name: 'plusEnabled' }));
    fireEvent.click(screen.getByRole('button', { name: 'Review 1 change' }));
    expect(await screen.findByRole('heading', { name: 'Review changes' })).toBeDefined();
    const row = screen.getByRole('row', { name: /plusEnabled/ });
    expect(within(row).getByText('true')).toBeDefined();

    fireEvent.change(screen.getByLabelText('Why is this needed?'), {
      target: { value: 'Release' },
    });
    fireEvent.change(screen.getByLabelText(/Note/), {
      target: { value: 'Plus launch for testers' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publish version 4' }));
    expect(await screen.findByText('Published version 4.', { selector: '.notice' })).toBeDefined();
    expect(api.writes()[0]?.body).toEqual({
      baseVersion: 3,
      flags: { plusEnabled: true, partnerProductsEnabled: false },
      values: live.values,
      minSupportedAppVersion: live.minSupportedAppVersion,
      reason: 'Release: Plus launch for testers',
    });
  });

  it('explains a version conflict instead of overwriting', async () => {
    fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/config': { status: 200, body: live },
      'PUT /admin/config': {
        status: 409,
        body: { error: { code: 'version_conflict', message: 'Config changed.' } },
      },
    });
    renderApp('/config');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'plusEnabled' }));
    fireEvent.click(screen.getByRole('button', { name: 'Review 1 change' }));
    fireEvent.change(await screen.findByLabelText(/Note/), { target: { value: 'Plus launch' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish version 4' }));
    expect(await screen.findByText(/Someone changed this after you opened it/)).toBeDefined();
  });
});

describe('A-09 content', () => {
  const faq = {
    key: 'faq.coins.cash',
    locale: 'en',
    kind: 'faq',
    body: 'Coins have no cash value.',
    version: 2,
    updatedAt: iso(-HOUR),
    updatedBy: 'admin@paisaroll.com',
  };

  it('shows a viewer the text read-only', async () => {
    fakeApi({ 'GET /admin/me': me('viewer'), 'GET /admin/content': page([faq]) });
    renderApp('/content');
    fireEvent.click(await screen.findByRole('button', { name: 'faq.coins.cash' }));
    const dialog = await screen.findByRole('dialog', { name: 'faq.coins.cash' });
    expect(within(dialog).queryByRole('textbox')).toBeNull();
    expect(within(dialog).getByText('Coins have no cash value.')).toBeDefined();
  });

  it('saves an admin edit as the next version against the version it was opened at', async () => {
    const api = fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/content': page([faq]),
      'PUT /admin/content/:key': (req) => ({
        status: 200,
        body: { ...faq, body: (req.body as { body: string }).body, version: 3 },
      }),
    });
    renderApp('/content');
    fireEvent.click(await screen.findByRole('button', { name: 'faq.coins.cash' }));
    const dialog = await screen.findByRole('dialog', { name: 'faq.coins.cash' });
    const text = 'Coins have no cash value and cannot be bought.';
    fireEvent.change(within(dialog).getByLabelText('Text'), { target: { value: text } });
    expect(within(dialog).getByText(text, { selector: '.preview' })).toBeDefined();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save as version 3' }));
    expect(
      await screen.findByText('Saved faq.coins.cash as version 3.', { selector: '.notice' }),
    ).toBeDefined();
    expect(api.writes()[0]).toMatchObject({
      method: 'PUT',
      path: '/admin/content/faq.coins.cash',
      body: { locale: 'en', kind: 'faq', body: text, baseVersion: 2 },
    });
  });

  it('shows an admin a consent notice read-only: it changes only after legal approval', async () => {
    const notice = { ...faq, key: 'consent.marketing', kind: 'legal', body: 'Notice text.' };
    fakeApi({ 'GET /admin/me': me('admin'), 'GET /admin/content': page([notice]) });
    renderApp('/content');
    fireEvent.click(await screen.findByRole('button', { name: 'consent.marketing' }));
    const dialog = await screen.findByRole('dialog', { name: 'consent.marketing' });
    expect(within(dialog).queryByRole('textbox')).toBeNull();
    expect(within(dialog).queryByRole('button', { name: /Save/ })).toBeNull();
    expect(within(dialog).getByText(/change only after legal approval/)).toBeDefined();
  });
});

describe('A-09 drafts, publish and roll back', () => {
  const draft = {
    key: 'legal.not_adviser',
    locale: 'en',
    kind: 'legal',
    body: 'Not a bank, NBFC or SEBI-registered adviser.',
    version: 3,
    status: 'draft',
    updatedAt: iso(-HOUR),
    updatedBy: 'support@paisaroll.com',
    publishedAt: null,
    publishedBy: null,
    legalSignoffOn: null,
  };
  const history = page([
    draft,
    { ...draft, version: 2, status: 'published', body: 'Live text.' },
    { ...draft, version: 1, status: 'retired', body: 'Old text.' },
  ]);

  it('lets support save drafts but not publish or roll back', async () => {
    fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/content': page([draft]),
      'GET /admin/content/:key/versions': history,
    });
    renderApp('/content');
    expect(await screen.findByRole('cell', { name: 'Draft' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'legal.not_adviser' }));
    const dialog = await screen.findByRole('dialog', { name: 'legal.not_adviser' });
    expect(within(dialog).getByLabelText('Text')).toBeDefined();
    expect(within(dialog).getByText(/nothing goes live until an admin publishes it/)).toBeDefined();
    expect(await within(dialog).findByRole('cell', { name: 'Retired' })).toBeDefined();
    expect(within(dialog).queryByRole('button', { name: /Publish/ })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: /Roll back/ })).toBeNull();
  });

  it('lets an admin publish a disclaimer draft with its legal sign-off date', async () => {
    const api = fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/content': page([draft]),
      'GET /admin/content/:key/versions': history,
      'POST /admin/content/:key/publish': {
        status: 200,
        body: { ...draft, status: 'published', legalSignoffOn: '2026-12-04' },
      },
    });
    renderApp('/content');
    fireEvent.click(await screen.findByRole('button', { name: 'legal.not_adviser' }));
    const dialog = await screen.findByRole('dialog', { name: 'legal.not_adviser' });
    const form = within(dialog).getByRole('form', { name: 'Publish version 3' });
    const publish = within(form).getByRole('button', {
      name: 'Publish version 3',
    }) as HTMLButtonElement;
    fireEvent.change(within(form).getByLabelText(/Note/), { target: { value: 'Counsel OK' } });
    expect(publish.disabled).toBe(true);
    fireEvent.change(within(form).getByLabelText('Legal sign-off date'), {
      target: { value: '2026-12-04' },
    });
    fireEvent.click(publish);
    expect(
      await screen.findByText('Published legal.not_adviser version 3.', { selector: '.notice' }),
    ).toBeDefined();
    expect(api.writes()[0]).toMatchObject({
      path: '/admin/content/legal.not_adviser/publish',
      body: {
        locale: 'en',
        version: 3,
        legalSignoffOn: '2026-12-04',
        reason: 'Copy review: Counsel OK',
      },
    });
  });

  it('lets an admin roll back to a version that was live before', async () => {
    const api = fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/content': page([draft]),
      'GET /admin/content/:key/versions': history,
      'POST /admin/content/:key/rollback': {
        status: 200,
        body: { ...draft, version: 4, status: 'published', body: 'Old text.' },
      },
    });
    renderApp('/content');
    fireEvent.click(await screen.findByRole('button', { name: 'legal.not_adviser' }));
    const dialog = await screen.findByRole('dialog', { name: 'legal.not_adviser' });
    // Only the retired version can be rolled back to.
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Roll back to version 1' }));
    expect(within(dialog).queryByRole('button', { name: 'Roll back to version 2' })).toBeNull();
    const section = within(dialog).getByRole('region', { name: 'Version history' });
    fireEvent.change(within(section).getByLabelText(/Note/), {
      target: { value: 'Typo went live' },
    });
    fireEvent.click(
      within(section).getAllByRole('button', { name: 'Roll back to version 1' }).at(-1)!,
    );
    expect(
      await screen.findByText(/Rolled back legal.not_adviser: version 4 is live/, {
        selector: '.notice',
      }),
    ).toBeDefined();
    expect(api.writes()[0]).toMatchObject({
      path: '/admin/content/legal.not_adviser/rollback',
      body: { locale: 'en', toVersion: 1, reason: 'Fix: Typo went live' },
    });
  });
});
