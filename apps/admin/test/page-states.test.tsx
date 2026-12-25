import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeApi, me, renderApp, USER_ID } from './support';

/**
 * What states.test.tsx leaves out: the console's first load, the lists inside a page (notes, a key's
 * history, a text's versions), and where the keyboard goes after "Try again" (screens.md §11;
 * accessibility.md §3.4).
 */
const never = () => new Promise<never>(() => {});
const page = (items: unknown[]) => ({ status: 200, body: { items, nextCursor: null } });
/** A 4xx, which App.tsx doesn't try again by itself. */
const refused = {
  status: 409,
  body: { error: { code: 'conflict', message: 'This can’t be shown right now.' } },
};
/** Refuses the first try, then answers. */
function refuseOnce(then: { status: number; body: unknown }) {
  let calls = 0;
  return () => (calls++ === 0 ? refused : then);
}

const request = {
  id: '0193a1b2-0000-7000-8000-000000000001',
  userId: USER_ID,
  kind: 'export',
  status: 'queued',
  requestedAt: '2026-12-10T05:00:00.000Z',
  dueBy: '2099-12-08T04:30:00.000Z',
  completedAt: null,
  downloadExpiresAt: null,
};
const queue = { 'GET /admin/me': me('support'), 'GET /admin/privacy/requests': page([request]) };

const config = {
  'GET /admin/me': me('viewer'),
  'GET /admin/config': {
    status: 200,
    body: {
      version: 3,
      publishedAt: '2026-12-10T05:00:00.000Z',
      publishedBy: 'admin@paisaroll.com',
      flags: { plusEnabled: false },
      values: {},
      minSupportedAppVersion: { android: '1.0.0', ios: '1.0.0' },
    },
  },
  'GET /admin/config/schema': { status: 200, body: { keys: [] } },
};

const faq = {
  key: 'faq.coins',
  locale: 'en',
  version: 2,
  status: 'published',
  body: 'Coins are a thank-you for saving.',
  updatedAt: '2026-12-10T05:00:00.000Z',
};
const content = {
  'GET /admin/me': me('viewer'),
  'GET /admin/content': page([faq]),
};

async function openNotes() {
  fireEvent.click(await screen.findByRole('button', { name: /^Notes on Data export/ }));
  return within(await screen.findByRole('dialog'));
}
async function openVersions() {
  fireEvent.click(await screen.findByRole('button', { name: /faq\.coins/ }));
  return within(await screen.findByRole('region', { name: 'Version history' }));
}

describe('the console itself', () => {
  it('says it is loading while the sign-in is checked, instead of an empty page', async () => {
    fakeApi({ 'GET /admin/me': never });
    renderApp('/users');
    expect(await screen.findByText('Loading…', {}, { timeout: 3000 })).toBeDefined();
  });

  it('says so when a page doesn’t exist', async () => {
    fakeApi({ 'GET /admin/me': me('viewer') });
    renderApp('/no-such-page');
    expect(await screen.findByText('Page not found.')).toBeDefined();
  });
});

describe('a list inside a page: loading', () => {
  it('A-01: says it is searching', async () => {
    fakeApi({ 'GET /admin/me': me('viewer'), 'POST /admin/users/search': never });
    renderApp('/users');
    fireEvent.change(await screen.findByLabelText('Mobile number, user ID or invite code'), {
      target: { value: '98765 43210' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('Searching…')).toBeDefined();
  });

  it('A-05: notes', async () => {
    fakeApi({ ...queue, 'GET /admin/privacy/requests/:id/notes': never });
    renderApp('/privacy-requests');
    expect(await (await openNotes()).findByText('Loading…')).toBeDefined();
  });

  it('A-08: a key’s history', async () => {
    fakeApi({ ...config, 'GET /admin/config/keys/:key/history': never });
    renderApp('/config');
    fireEvent.click(await screen.findByText('Change history: plusEnabled'));
    expect(await screen.findByText('Loading…')).toBeDefined();
  });

  it('A-09: a text’s versions', async () => {
    fakeApi({ ...content, 'GET /admin/content/:key/versions': never });
    renderApp('/content');
    expect(await (await openVersions()).findByText('Loading…')).toBeDefined();
  });
});

describe('"Try again" keeps the keyboard in place', () => {
  /** Presses it as a keyboard does: with the focus on it. */
  function pressTryAgain(button: HTMLElement) {
    button.focus();
    fireEvent.click(button);
  }

  it('on a page: focus goes to the page’s content, not the top of the document', async () => {
    fakeApi({ 'GET /admin/me': me('viewer'), 'GET /admin/audit': refuseOnce(page([])) });
    renderApp('/audit');
    pressTryAgain(await screen.findByRole('button', { name: 'Try again' }));
    await screen.findByText('No entries.');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('main')));
  });

  it('in an open key: focus goes back to the line that opened it', async () => {
    fakeApi({ ...config, 'GET /admin/config/keys/:key/history': refuseOnce(page([])) });
    renderApp('/config');
    const summary = await screen.findByText('Change history: plusEnabled');
    fireEvent.click(summary);
    pressTryAgain(await screen.findByRole('button', { name: 'Try again' }));
    await screen.findByText('No changes since the first version.');
    await waitFor(() => expect(document.activeElement).toBe(summary));
  });

  it('in a dialog: focus stays in the dialog', async () => {
    fakeApi({ ...queue, 'GET /admin/privacy/requests/:id/notes': refuseOnce(page([])) });
    renderApp('/privacy-requests');
    const dialog = await openNotes();
    pressTryAgain(await dialog.findByRole('button', { name: 'Try again' }));
    await dialog.findByText('No notes yet.');
    await waitFor(() =>
      expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true),
    );
  });

  it('leaves the focus alone when it has already moved on', async () => {
    fakeApi({ 'GET /admin/me': me('viewer'), 'GET /admin/audit': refuseOnce(page([])) });
    renderApp('/audit');
    const retry = await screen.findByRole('button', { name: 'Try again' });
    const link = screen.getByRole('link', { name: 'Users' });
    fireEvent.click(retry);
    link.focus();
    await screen.findByText('No entries.');
    expect(document.activeElement).toBe(link);
  });
});
