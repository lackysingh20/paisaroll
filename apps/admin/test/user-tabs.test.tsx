import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeApi, me, renderApp, USER_ID, userDetail } from './support';

const tracker = (over: Record<string, unknown> = {}) => ({
  cycleStart: '2026-12-01',
  cycleEnd: '2026-12-31',
  lastSyncAt: '2026-12-06T04:31:00.000Z',
  entryCounts: { total: 3, last30Days: 2 },
  balanceUpdatedAt: '2026-12-06T04:30:00.000Z',
  balanceOutdated: null,
  streak: { current: 4, best: 9 },
  lastEntryOn: '2026-12-06',
  ...over,
});

const note = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  kind: 'N01',
  channel: 'push',
  status: 'sent',
  createdAt: '2026-12-04T01:00:00.000Z',
  scheduledFor: '2026-12-04T15:30:00.000Z',
  sentAt: '2026-12-04T15:30:05.000Z',
  skipReason: null,
  ...over,
});

describe('A-02 tracker tab', () => {
  it('shows the cycle, balance freshness, streak, last entry and counts, with no amounts', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'GET /admin/users/:id/tracker': { status: 200, body: tracker() },
    });
    renderApp(`/users/${USER_ID}`);
    fireEvent.click(await screen.findByRole('tab', { name: 'Tracker' }));
    const panel = await screen.findByRole('tabpanel');
    expect(await within(panel).findByText('1 Dec 2026 – 31 Dec 2026')).toBeDefined();
    expect(within(panel).getByText(/Up to date/)).toBeDefined();
    expect(within(panel).getByText('4 days (best 9)')).toBeDefined();
    expect(within(panel).getByText('6 Dec 2026')).toBeDefined();
    expect(within(panel).getByText('3 in total, 2 in the last 30 days')).toBeDefined();
    expect(panel.textContent).not.toMatch(/₹/);
  });

  it('says when the tracker is not set up, and why a balance is outdated', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'GET /admin/users/:id/tracker': {
        status: 200,
        body: tracker({
          cycleStart: null,
          cycleEnd: null,
          balanceUpdatedAt: null,
          lastSyncAt: null,
          lastEntryOn: null,
          entryCounts: { total: 0, last30Days: 0 },
          streak: { current: 0, best: 0 },
        }),
      },
    });
    renderApp(`/users/${USER_ID}?tab=tracker`);
    expect(await screen.findByText('Tracker not set up yet.')).toBeDefined();
    expect(screen.getByText('No sync in the last 90 days.')).toBeDefined();
    expect(screen.getByText('No entries yet.')).toBeDefined();
  });

  it('names the reason for an outdated balance', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'GET /admin/users/:id/tracker': {
        status: 200,
        body: tracker({ balanceOutdated: 'salary_not_credited' }),
      },
    });
    renderApp(`/users/${USER_ID}?tab=tracker`);
    expect(await screen.findByText(/Outdated: salary not logged yet/)).toBeDefined();
  });

  it('shows a refusal with a retry', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'GET /admin/users/:id/tracker': {
        status: 403,
        body: { error: { code: 'forbidden', message: "You don't have access to this." } },
      },
    });
    renderApp(`/users/${USER_ID}?tab=tracker`);
    expect(await screen.findByText("You don't have access to this.")).toBeDefined();
    expect(screen.getByRole('button', { name: /Try again/ })).toBeDefined();
  });
});

describe('A-02 notifications tab', () => {
  it('lists notifications newest first, with status, times and skip reason, and loads more', async () => {
    const api = fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'GET /admin/users/:id/notifications': (req) =>
        new URLSearchParams(req.search).get('cursor')
          ? { status: 200, body: { items: [note('n3', { kind: 'N01' })], nextCursor: null } }
          : {
              status: 200,
              body: {
                items: [
                  note('n1', { kind: 'N05', channel: 'sms', status: 'scheduled', sentAt: null }),
                  note('n2', {
                    kind: 'N07',
                    status: 'skipped',
                    sentAt: null,
                    skipReason: 'quiet_hours',
                  }),
                ],
                nextCursor: 'c1',
              },
            },
    });
    renderApp(`/users/${USER_ID}`);
    fireEvent.click(await screen.findByRole('tab', { name: 'Notifications' }));
    const table = await screen.findByRole('table', { name: /Notifications, newest first/ });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((r) => (r as HTMLTableRowElement).cells[0]!.textContent)).toEqual([
      'N05',
      'N07',
    ]);
    expect(within(rows[0]!).getByText('SMS')).toBeDefined();
    expect(within(rows[0]!).getByText('Planned')).toBeDefined();
    expect(within(rows[1]!).getByText('Not sent: quiet_hours')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await within(table).findByText('N01')).toBeDefined();
    expect(api.calls.filter((c) => c.path.endsWith('/notifications'))).toHaveLength(2);
  });

  it('says when there are none', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/users/:id': { status: 200, body: userDetail() },
      'GET /admin/users/:id/notifications': { status: 200, body: { items: [], nextCursor: null } },
    });
    renderApp(`/users/${USER_ID}?tab=notifications`);
    expect(await screen.findByText('No notifications planned or sent.')).toBeDefined();
  });
});
