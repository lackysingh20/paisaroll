import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { diffConfig } from '../src/screens/Config';
import { fakeApi, me, renderApp } from './support';

const live = {
  version: 3,
  flags: { plusEnabled: false },
  values: { 'reminders.maxPerDay': 2, sync_epoch: 1 },
  minSupportedAppVersion: { android: '1.0.0', ios: '1.0.0' },
  publishedAt: '2026-12-05T04:30:00.000Z',
  publishedBy: 'admin@paisaroll.com',
};

const specs = {
  keys: [
    {
      key: 'plusEnabled',
      section: 'flags',
      type: 'boolean',
      default: false,
      locked: false,
      editRole: 'admin',
      description: 'PaisaRoll Plus is switched on.',
    },
    {
      key: 'reminders.maxPerDay',
      section: 'values',
      type: 'integer',
      default: 2,
      min: 1,
      max: 5,
      unit: 'reminders',
      locked: false,
      editRole: 'admin',
      description: 'Reminders a day at most.',
    },
    {
      key: 'sync_epoch',
      section: 'values',
      type: 'integer',
      default: 1,
      min: 1,
      locked: true,
      editRole: null,
      description: 'Raising it makes every phone resync.',
    },
  ],
};

describe('A-08 key specs as help text', () => {
  it('shows each key’s description, range, unit and who may edit it', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/config': { status: 200, body: live },
      'GET /admin/config/schema': { status: 200, body: specs },
    });
    renderApp('/config');
    expect(
      await screen.findByText('PaisaRoll Plus is switched on. Admins can change it.'),
    ).toBeDefined();
    expect(
      screen.getByText(
        'Reminders a day at most. Whole number, 1 to 5 reminders. Admins can change it.',
      ),
    ).toBeDefined();
    expect(
      screen.getByText(
        'Raising it makes every phone resync. Whole number, at least 1. No one can change it here.',
      ),
    ).toBeDefined();
  });

  it('flags a value outside its range in the editor and blocks review', async () => {
    fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/config': { status: 200, body: live },
      'GET /admin/config/schema': { status: 200, body: specs },
    });
    renderApp('/config');
    await screen.findByText(/Reminders a day at most/);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const input = screen.getByRole('textbox', { name: 'reminders.maxPerDay' });
    expect(input.getAttribute('aria-describedby')).toBeTruthy();
    expect(document.getElementById(input.getAttribute('aria-describedby')!)!.textContent).toContain(
      '1 to 5 reminders',
    );
    fireEvent.change(input, { target: { value: '9' } });
    expect(screen.getByRole('alert').textContent).toContain('reminders.maxPerDay');
    expect((screen.getByRole('button', { name: /^Review/ }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('diffConfig checks ranges when it has the specs', () => {
    const draft = {
      flags: { plusEnabled: false },
      values: { 'reminders.maxPerDay': '0', sync_epoch: '1' },
      android: '1.0.0',
      ios: '1.0.0',
    };
    expect(diffConfig(live, draft).invalid).toEqual([]);
    expect(diffConfig(live, draft, specs.keys as never).invalid).toEqual(['reminders.maxPerDay']);
  });
});

describe('A-08 per-key change history', () => {
  it('loads a key’s history only when opened: who, when, old → new and why', async () => {
    const api = fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/config': { status: 200, body: live },
      'GET /admin/config/schema': { status: 200, body: specs },
      'GET /admin/config/keys/:key/history': (req) =>
        req.path.includes('plusEnabled')
          ? {
              status: 200,
              body: {
                items: [
                  {
                    version: 3,
                    at: '2026-12-05T04:30:00.000Z',
                    by: 'admin@paisaroll.com',
                    from: true,
                    to: false,
                    reason: 'Release: pilot over',
                  },
                ],
                nextCursor: null,
              },
            }
          : { status: 200, body: { items: [], nextCursor: null } },
    });
    renderApp('/config');
    await screen.findByText(/PaisaRoll Plus is switched on/);
    expect(api.calls.filter((c) => c.path.includes('/history'))).toHaveLength(0);

    fireEvent.click(screen.getByText('Change history: plusEnabled'));
    const list = await screen.findByRole('list', { name: 'Changes to plusEnabled' });
    expect(within(list).getByText(/true → false/)).toBeDefined();
    expect(within(list).getByText(/admin@paisaroll\.com/)).toBeDefined();
    expect(within(list).getByText(/Release: pilot over/)).toBeDefined();
    expect(within(list).getByText(/version 3/)).toBeDefined();

    fireEvent.click(screen.getByText('Change history: sync_epoch'));
    expect(await screen.findByText('No changes since the first version.')).toBeDefined();
  });

  it('still shows the config when the specs can’t be loaded', async () => {
    fakeApi({ 'GET /admin/me': me('viewer'), 'GET /admin/config': { status: 200, body: live } });
    renderApp('/config');
    expect(await screen.findByText(/Version 3, published/)).toBeDefined();
    expect(screen.getByText('plusEnabled')).toBeDefined();
  });
});
