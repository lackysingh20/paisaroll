import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeApi, me, ME_ID, renderApp } from './support';

const OTHER = '0193a1b2-0000-7000-8000-0000000000e1';
const staffList = {
  status: 200,
  body: {
    items: [
      {
        id: ME_ID,
        email: 'admin@paisaroll.com',
        role: 'admin',
        active: true,
        signedIn: true,
        createdAt: '2026-12-01T05:00:00.000Z',
        createdBy: 'migration',
      },
      {
        id: OTHER,
        email: 'meera@paisaroll.com',
        role: 'viewer',
        active: true,
        signedIn: false,
        createdAt: '2026-12-02T05:00:00.000Z',
        createdBy: 'admin@paisaroll.com',
      },
    ],
  },
};

describe('A-11 staff and roles', () => {
  it('is in the navigation for admins only', async () => {
    fakeApi({ 'GET /admin/me': me('support') });
    renderApp('/users');
    await screen.findByRole('link', { name: 'Users' });
    expect(screen.queryByRole('link', { name: 'Staff' })).toBeNull();
  });

  it('lists staff, marks you and offers no change to your own row', async () => {
    fakeApi({ 'GET /admin/me': me('admin'), 'GET /admin/staff': staffList });
    renderApp('/staff');
    expect(await screen.findByText('meera@paisaroll.com')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Staff' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Not yet')).toBeDefined();
    expect(screen.getByText('You')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Change admin@paisaroll.com' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Change meera@paisaroll.com' })).toBeDefined();
    expect(screen.getByText(/Google sign-in allow-list/)).toBeDefined();
  });

  it('adds a staff member with a role and a reason', async () => {
    const api = fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/staff': staffList,
      'POST /admin/staff': {
        status: 201,
        body: {
          id: '0193a1b2-0000-7000-8000-0000000000e2',
          email: 'ravi@paisaroll.com',
          role: 'support',
          active: true,
          signedIn: false,
          createdAt: '2026-12-06T05:00:00.000Z',
          createdBy: 'admin@paisaroll.com',
        },
      },
    });
    renderApp('/staff');
    const form = await screen.findByRole('form', { name: 'Add a staff member' });
    const add = within(form).getByRole('button', { name: 'Add staff member' }) as HTMLButtonElement;
    fireEvent.change(within(form).getByLabelText('Google account email'), {
      target: { value: 'ravi@paisaroll.com' },
    });
    fireEvent.change(within(form).getByLabelText('Role'), { target: { value: 'support' } });
    expect(add.disabled).toBe(true);
    fireEvent.change(within(form).getByLabelText(/Note/), { target: { value: 'Ticket 88' } });
    fireEvent.click(add);
    expect(
      await screen.findByText('Added ravi@paisaroll.com as Support.', { selector: '.notice' }),
    ).toBeDefined();
    expect(api.writes()).toEqual([
      expect.objectContaining({
        method: 'POST',
        path: '/admin/staff',
        body: { email: 'ravi@paisaroll.com', role: 'support', reason: 'New joiner: Ticket 88' },
      }),
    ]);
  });

  it('sends only what changed, and shows why a change was refused', async () => {
    const api = fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/staff': staffList,
      'PATCH /admin/staff/:id': {
        status: 409,
        body: {
          error: {
            code: 'last_admin',
            message: 'This would leave no active admin. Add another admin first.',
          },
        },
      },
    });
    renderApp('/staff');
    fireEvent.click(await screen.findByRole('button', { name: 'Change meera@paisaroll.com' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change meera@paisaroll.com' });
    const save = within(dialog).getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    fireEvent.change(within(dialog).getByLabelText(/Note/), {
      target: { value: 'Moved to support' },
    });
    expect(save.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText('Role'), { target: { value: 'support' } });
    fireEvent.click(save);
    expect(
      await within(dialog).findByText('This would leave no active admin. Add another admin first.'),
    ).toBeDefined();
    await waitFor(() => expect(api.writes()).toHaveLength(1));
    expect(api.writes()[0]).toMatchObject({
      path: `/admin/staff/${OTHER}`,
      body: { role: 'support', reason: 'Role change: Moved to support' },
    });
    expect(api.writes()[0]!.body).not.toHaveProperty('active');
  });

  it('warns before switching someone off', async () => {
    fakeApi({ 'GET /admin/me': me('admin'), 'GET /admin/staff': staffList });
    renderApp('/staff');
    fireEvent.click(await screen.findByRole('button', { name: 'Change meera@paisaroll.com' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change meera@paisaroll.com' });
    fireEvent.click(within(dialog).getByLabelText('Can use the console'));
    expect(within(dialog).getByText(/lose access to the console/)).toBeDefined();
  });
});
