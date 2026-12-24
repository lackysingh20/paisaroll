import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fakeApi, me, renderApp, USER_ID, userDetail } from './support';

/** Parts of PRD §13 and screens.md §11 that had no screen: found by reading both against the code. */
const api = (file: string) =>
  readFileSync(resolve(import.meta.dirname, '../../api/src', file), 'utf8');
const page = <T,>(items: T[]) => ({ status: 200, body: { items, nextCursor: null } });

describe('A-10: the log can be filtered by every action (PRD §13.10)', () => {
  const files = [
    'admin/bootstrap.ts',
    'modules/auth/session-service.ts',
    'modules/privacy/analytics-withdrawal.ts',
    'modules/privacy/deletion-service.ts',
    'modules/privacy/erasure.ts',
    'modules/privacy/export-service.ts',
    'modules/privacy/rekey.ts',
  ];
  const staff = /export type AuditAction =([^;]+);/.exec(api('admin/audit.ts'))![1]!;
  const written = new Set([
    ...[...staff.matchAll(/'([^']+)'/g)].map((m) => m[1]!),
    ...files.flatMap((f) =>
      [...api(f).matchAll(/action: '([a-z_]+\.[a-z_.]+)'/g)].map((m) => m[1]!),
    ),
  ]);

  it('offers every action the api and its jobs write, and no other', async () => {
    fakeApi({ 'GET /admin/me': me('viewer'), 'GET /admin/audit': page([]) });
    renderApp('/audit');
    const select = (await screen.findByLabelText('Action')) as HTMLSelectElement;
    const offered = [...select.options].map((o) => o.value).filter(Boolean);
    expect(written.size).toBeGreaterThan(20);
    expect(offered.sort()).toEqual([...written].sort());
  });

  it('filters by one that has no agreed words, shown as stored', async () => {
    const calls = fakeApi({ 'GET /admin/me': me('viewer'), 'GET /admin/audit': page([]) }).calls;
    renderApp('/audit');
    fireEvent.change(await screen.findByLabelText('Action'), { target: { value: 'coins.adjust' } });
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    await waitFor(() => expect(calls.at(-1)!.search).toContain('action=coins.adjust'));
  });
});

describe('A-08: each key shows its default (PRD §13.8)', () => {
  it('beside the live value, with a flag in the words the table uses', async () => {
    const spec = { locked: false, editRole: 'admin' };
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/config': {
        status: 200,
        body: {
          version: 3,
          flags: { plusEnabled: true },
          values: { 'reminders.maxPerDay': 4 },
          minSupportedAppVersion: { android: '1.0.0', ios: '1.0.0' },
          publishedAt: '2026-12-05T04:30:00.000Z',
          publishedBy: 'admin@paisaroll.com',
        },
      },
      'GET /admin/config/schema': {
        status: 200,
        body: {
          keys: [
            {
              ...spec,
              key: 'plusEnabled',
              section: 'flags',
              type: 'boolean',
              default: false,
              description: 'Plus.',
            },
            {
              ...spec,
              key: 'reminders.maxPerDay',
              section: 'values',
              type: 'integer',
              default: 2,
              description: 'Reminders.',
            },
          ],
        },
      },
    });
    renderApp('/config');
    const flags = within(await screen.findByRole('table', { name: 'Feature flags' }));
    expect(await flags.findByText('Default: Off')).toBeDefined();
    expect(screen.getByText('Default: 2')).toBeDefined();
  });
});

describe('A-02 leads to A-07 (screens.md §11)', () => {
  const open = (status: string) => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'GET /admin/users/:id/referrals': {
        status: 200,
        body: {
          items: [
            {
              id: '0193a1b2-0000-7000-8000-0000000000aa',
              side: 'referrer',
              status,
              flags: [],
              createdAt: '2026-12-05T04:30:00.000Z',
            },
          ],
        },
      },
    });
    renderApp(`/users/${USER_ID}?tab=referrals`);
  };

  it('from a referral that is waiting for review', async () => {
    open('pending_review');
    const link = await screen.findByRole('link', { name: 'Referral review' });
    expect(link.getAttribute('href')).toBe('/referrals/review');
  });

  it('and not from one that is not', async () => {
    open('rewarded');
    await screen.findByRole('cell', { name: 'Rewarded' });
    expect(screen.queryByRole('link', { name: 'Referral review' })).toBeNull();
  });
});
