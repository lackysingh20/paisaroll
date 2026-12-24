import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeApi, ME_ID, me, renderApp, USER_ID, userDetail } from './support';

/**
 * The empty and error states `states.test.tsx` doesn't reach: lists inside a user or a dialog, and
 * a refused write in each remaining form. A refusal must show admin-api's words, keep what was
 * typed, and never announce success.
 */
const page = <T,>(items: T[], nextCursor: string | null = null) => ({
  status: 200,
  body: { items, nextCursor },
});
const refused = {
  status: 400,
  body: { error: { code: 'invalid_request', message: 'Some details are not valid.' } },
};
const REFUSAL = 'Some details are not valid.';
const at = '2026-12-05T04:30:00.000Z';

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
const draft = {
  key: 'faq.coins.cash',
  locale: 'en',
  kind: 'faq',
  body: 'Coins have no cash value.',
  version: 3,
  status: 'draft',
  updatedAt: at,
  updatedBy: 'support@paisaroll.com',
  publishedAt: null,
  publishedBy: null,
  legalSignoffOn: null,
};
const versions = page([draft, { ...draft, version: 1, status: 'retired', body: 'Old text.' }]);

const typeNote = (scope: HTMLElement, text: string) =>
  fireEvent.change(within(scope).getByLabelText(/^Note/), { target: { value: text } });
const press = (scope: HTMLElement, name: string) =>
  fireEvent.click(within(scope).getAllByRole('button', { name }).at(-1)!);
const refusalIn = async (scope: HTMLElement) =>
  expect((await within(scope).findByRole('alert')).textContent).toContain(REFUSAL);

describe('A-02 tabs with nothing in them', () => {
  it.each([
    ['devices', 'No devices.', { devices: [] }],
    ['consents', 'No consent answers yet.', { consents: [] }],
    ['privacy', 'No export or deletion requests.', { privacyRequests: [] }],
  ])('%s: "%s"', async (tab, text, over) => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/users/:id': { status: 200, body: userDetail(over) },
    });
    renderApp(`/users/${USER_ID}?tab=${tab}`);
    expect(await screen.findByText(text)).toBeDefined();
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('A-02 privacy requests tab', () => {
  it('lists the user’s requests in words', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/users/:id': {
        status: 200,
        body: userDetail({
          privacyRequests: [
            {
              id: request.id,
              kind: 'delete',
              status: 'scheduled',
              requestedAt: at,
            },
          ],
        }),
      },
    });
    renderApp(`/users/${USER_ID}?tab=privacy`);
    const row = await screen.findByRole('row', { name: /^Account deletion/ });
    expect(within(row).getByRole('cell', { name: 'Scheduled' })).toBeDefined();
  });
});

describe('A-05 privacy queue', () => {
  it('says so when no request has the chosen status', async () => {
    fakeApi({ 'GET /admin/me': me('viewer'), 'GET /admin/privacy/requests': page([]) });
    renderApp('/privacy-requests?status=cancelled');
    expect(await screen.findByText('No requests with this status.')).toBeDefined();
  });

  it('shows an error with "Try again" when more requests can’t be loaded', async () => {
    let ok = false;
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/privacy/requests': (req) =>
        new URLSearchParams(req.search).has('cursor') && !ok ? refused : page([request], 'p2'),
    });
    renderApp('/privacy-requests');
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    expect((await screen.findByRole('alert')).textContent).toContain(REFUSAL);
    ok = true;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect((await screen.findAllByRole('cell', { name: 'Data export' })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  async function openNotes(notes: Parameters<typeof fakeApi>[0]) {
    fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/privacy/requests': page([request]),
      ...notes,
    });
    renderApp('/privacy-requests');
    fireEvent.click(await screen.findByRole('button', { name: /^Notes on Data export/ }));
    return screen.findByRole('dialog', { name: 'Notes: Data export' });
  }

  it('says when a request has no notes', async () => {
    const dialog = await openNotes({
      'GET /admin/privacy/requests/:id/notes': { status: 200, body: { items: [] } },
    });
    expect(await within(dialog).findByText('No notes yet.')).toBeDefined();
  });

  it('shows an error with "Try again" when the notes can’t be loaded', async () => {
    let ok = false;
    const dialog = await openNotes({
      'GET /admin/privacy/requests/:id/notes': () =>
        ok ? { status: 200, body: { items: [] } } : refused,
    });
    await refusalIn(dialog);
    ok = true;
    press(dialog, 'Try again');
    expect(await within(dialog).findByText('No notes yet.')).toBeDefined();
  });

  it('keeps the note that was typed when adding it is refused', async () => {
    const dialog = await openNotes({
      'GET /admin/privacy/requests/:id/notes': { status: 200, body: { items: [] } },
      'POST /admin/privacy/requests/:id/notes': refused,
    });
    const field = within(dialog).getByLabelText('Add a note') as HTMLTextAreaElement;
    fireEvent.change(field, { target: { value: 'Asked the on-call engineer' } });
    press(dialog, 'Add note');
    await refusalIn(dialog);
    expect(field.value).toBe('Asked the on-call engineer');
  });
});

describe('refused actions on a user', () => {
  it('A-04: a refused OTP unlock shows the error and no confirmation', async () => {
    fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'POST /admin/users/:id/otp/unlock': refused,
    });
    renderApp(`/users/${USER_ID}?tab=devices`);
    fireEvent.click(await screen.findByRole('button', { name: 'Unlock OTP' }));
    const dialog = await screen.findByRole('dialog', { name: 'Unlock OTP' });
    typeNote(dialog, 'Ticket 4821');
    press(dialog, 'Unlock');
    await refusalIn(dialog);
    expect(screen.queryByText('OTP unlocked.')).toBeNull();
  });

  it('A-02: a refused consent withdrawal shows the error and no confirmation', async () => {
    fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/users/:id': {
        status: 200,
        body: userDetail({ consents: [{ type: 'marketing', status: 'granted', updatedAt: at }] }),
      },
      'POST /admin/users/:id/consents/:type/withdraw': refused,
    });
    renderApp(`/users/${USER_ID}?tab=consents`);
    fireEvent.click(await screen.findByRole('button', { name: 'Record withdrawal: Marketing' }));
    const dialog = await screen.findByRole('dialog', { name: 'Record withdrawal: Marketing' });
    fireEvent.change(within(dialog).getByLabelText('Ticket or chat reference'), {
      target: { value: 'WA-2291' },
    });
    typeNote(dialog, 'Asked on WhatsApp');
    press(dialog, 'Record withdrawal');
    await refusalIn(dialog);
    expect(screen.queryByText(/^Withdrawal recorded/)).toBeNull();
  });

  it('A-03: past 30 reveals an hour, shows the wait and reveals nothing', async () => {
    const message = 'Too many requests. Please try again in a little while.';
    fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'POST /admin/users/:id/reveal': {
        status: 429,
        body: { error: { code: 'rate_limited', message, retryAfterSeconds: 600 } },
      },
    });
    renderApp(`/users/${USER_ID}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Reveal mobile number' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reveal mobile number' });
    typeNote(dialog, 'Ticket 4821');
    press(dialog, 'Reveal');
    expect((await within(dialog).findByRole('alert')).textContent).toContain(message);
    expect(screen.queryByText(/^Shown until/)).toBeNull();
  });
});

describe('A-08 change history', () => {
  it('shows an error with "Try again" when a key’s history can’t be loaded', async () => {
    let ok = false;
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/config': {
        status: 200,
        body: {
          version: 3,
          flags: { plusEnabled: false },
          values: {},
          minSupportedAppVersion: { android: '1.0.0', ios: '1.0.0' },
          publishedAt: at,
          publishedBy: 'admin@paisaroll.com',
        },
      },
      'GET /admin/config/keys/:key/history': () => (ok ? page([]) : refused),
    });
    renderApp('/config');
    fireEvent.click(await screen.findByText('Change history: plusEnabled'));
    expect((await screen.findByRole('alert')).textContent).toContain(REFUSAL);
    ok = true;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No changes since the first version.')).toBeDefined();
  });
});

describe('A-09 content', () => {
  async function openItem(role: 'support' | 'admin', routes: Parameters<typeof fakeApi>[0]) {
    fakeApi({
      'GET /admin/me': me(role),
      'GET /admin/content': page([draft]),
      'GET /admin/content/:key/versions': versions,
      ...routes,
    });
    renderApp('/content');
    fireEvent.click(await screen.findByRole('button', { name: 'faq.coins.cash' }));
    return screen.findByRole('dialog', { name: 'faq.coins.cash' });
  }

  it('keeps the edited text when a save meets someone else’s newer version', async () => {
    const dialog = await openItem('support', {
      'PUT /admin/content/:key': {
        status: 409,
        body: { error: { code: 'version_conflict', message: 'Changed.' } },
      },
    });
    const text = within(dialog).getByLabelText('Text') as HTMLTextAreaElement;
    fireEvent.change(text, { target: { value: 'A better answer.' } });
    press(dialog, 'Save as version 4');
    expect((await within(dialog).findByRole('alert')).textContent).toContain(
      'Someone changed this after you opened it.',
    );
    expect(text.value).toBe('A better answer.');
    expect(screen.queryByText(/^Saved /)).toBeNull();
  });

  it('shows a refused publish in the form', async () => {
    const dialog = await openItem('admin', { 'POST /admin/content/:key/publish': refused });
    const form = within(dialog).getByRole('form', { name: 'Publish version 3' });
    typeNote(form, 'Checked');
    press(form, 'Publish version 3');
    await refusalIn(form);
    expect(screen.queryByText(/^Published /)).toBeNull();
  });

  it('shows a refused roll back in the form', async () => {
    const dialog = await openItem('admin', { 'POST /admin/content/:key/rollback': refused });
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Roll back to version 1' }));
    const history = within(dialog).getByRole('region', { name: 'Version history' });
    typeNote(history, 'Typo went live');
    press(history, 'Roll back to version 1');
    await refusalIn(history);
    expect(screen.queryByText(/^Rolled back /)).toBeNull();
  });

  it('shows an error with "Try again" when the versions can’t be loaded', async () => {
    let ok = false;
    const dialog = await openItem('support', {
      'GET /admin/content/:key/versions': () => (ok ? versions : refused),
    });
    await refusalIn(dialog);
    ok = true;
    press(dialog, 'Try again');
    expect(await within(dialog).findByRole('cell', { name: 'Retired' })).toBeDefined();
  });
});

describe('A-11 adding staff', () => {
  it('shows why an email was refused and keeps it in the field', async () => {
    fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/staff': {
        status: 200,
        body: {
          items: [
            {
              id: ME_ID,
              email: 'admin@paisaroll.com',
              role: 'admin',
              active: true,
              signedIn: true,
              createdAt: at,
              createdBy: 'migration',
            },
          ],
        },
      },
      'POST /admin/staff': {
        status: 409,
        body: {
          error: {
            code: 'staff_exists',
            message: 'Someone with this email is already on the staff list.',
          },
        },
      },
    });
    renderApp('/staff');
    const form = await screen.findByRole('form', { name: 'Add a staff member' });
    const email = within(form).getByLabelText('Google account email') as HTMLInputElement;
    fireEvent.change(email, { target: { value: 'admin@paisaroll.com' } });
    typeNote(form, 'Ticket 88');
    press(form, 'Add staff member');
    await waitFor(() =>
      expect(within(form).getByRole('alert').textContent).toContain(
        'Someone with this email is already on the staff list.',
      ),
    );
    expect(email.value).toBe('admin@paisaroll.com');
    expect(screen.queryByText(/^Added /)).toBeNull();
  });
});
