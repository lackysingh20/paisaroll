import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeApi, me, renderApp } from './support';

describe('App shell and sign-in guard', () => {
  it('renders the console name, the staff member and the audit notice', async () => {
    fakeApi({ 'GET /admin/me': me('support') });
    renderApp('/users');
    expect(await screen.findByText('PaisaRoll admin')).toBeDefined();
    expect(screen.getByText('support@paisaroll.com')).toBeDefined();
    expect(screen.getByText('Support')).toBeDefined();
    expect(screen.getByText(/recorded in the audit log/)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Users' }).getAttribute('aria-current')).toBe('page');
  });

  it('opens on user search', async () => {
    fakeApi({ 'GET /admin/me': me('viewer') });
    const { history } = renderApp('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Find a user' })).toBeDefined();
    expect(history.location.pathname).toBe('/users');
  });

  it('tells a Google account that is not staff to ask an admin, and shows no screens', async () => {
    fakeApi({
      'GET /admin/me': {
        status: 403,
        body: { error: { code: 'forbidden', message: "You don't have access to this." } },
      },
    });
    renderApp('/users');
    expect(await screen.findByText(/isn't set up for the admin console/)).toBeDefined();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Find a user' })).toBeNull();
  });

  it('asks for a reload when the IAP session has expired', async () => {
    fakeApi({
      'GET /admin/me': {
        status: 401,
        body: { error: { code: 'unauthorized', message: 'Please sign in to continue.' } },
      },
    });
    renderApp('/audit');
    expect(await screen.findByText(/sign-in has expired/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeDefined();
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('offers a skip link to the main content', async () => {
    fakeApi({ 'GET /admin/me': me('viewer') });
    renderApp('/users');
    const skip = await screen.findByRole('link', { name: 'Skip to content' });
    expect(skip.getAttribute('href')).toBe('#main');
    expect(document.getElementById('main')).not.toBeNull();
  });
});
