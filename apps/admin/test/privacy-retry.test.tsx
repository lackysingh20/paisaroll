import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Schemas } from '../src/api/client';
import { fakeApi, me, renderApp, USER_ID } from './support';

type Item = Schemas['AdminPrivacyRequest'];

const REQUEST_ID = '0193a1b2-0000-7000-8000-000000000001';
const PAST = '2020-01-04T04:30:00.000Z';
const FUTURE = '2099-12-08T04:30:00.000Z';

const item = (over: Partial<Item> = {}): Item => ({
  id: REQUEST_ID,
  userId: USER_ID,
  kind: 'export',
  status: 'queued',
  requestedAt: '2020-01-01T04:30:00.000Z',
  dueBy: PAST,
  completedAt: null,
  downloadExpiresAt: null,
  ...over,
});
const queue = (...items: Item[]) => ({ status: 200, body: { items, nextCursor: null } });
const RETRY = /^Retry Data export/;

async function openDialog() {
  fireEvent.click(await screen.findByRole('button', { name: RETRY }));
  const dialog = await screen.findByRole('dialog', { name: 'Retry data export' });
  const submit = within(dialog).getByRole('button', { name: 'Queue again' }) as HTMLButtonElement;
  const note = (value: string) =>
    fireEvent.change(within(dialog).getByLabelText(/^Note/), { target: { value } });
  return { dialog, submit, note };
}

describe('A-05 retry an overdue export', () => {
  it.each(['queued', 'processing'] as const)(
    'offers it for an overdue %s export',
    async (status) => {
      fakeApi({
        'GET /admin/me': me('support'),
        'GET /admin/privacy/requests': queue(item({ status })),
      });
      renderApp('/privacy-requests');
      expect(await screen.findByRole('button', { name: RETRY })).toBeDefined();
    },
  );

  it.each<[string, Partial<Item>]>([
    ['a queued export still in time', { dueBy: FUTURE }],
    ['a processing export still in time', { status: 'processing', dueBy: FUTURE }],
    ['a ready export', { status: 'ready' }],
    ['an expired export', { status: 'expired' }],
    ['an overdue deletion', { kind: 'delete', status: 'scheduled' }],
  ])('does not offer it for %s', async (_name, over) => {
    fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/privacy/requests': queue(item(over)),
    });
    renderApp('/privacy-requests');
    await screen.findByRole('button', { name: /^Notes on/ });
    expect(screen.queryByRole('button', { name: /^Retry/ })).toBeNull();
  });

  it('gives a viewer no retry', async () => {
    fakeApi({ 'GET /admin/me': me('viewer'), 'GET /admin/privacy/requests': queue(item()) });
    renderApp('/privacy-requests');
    await screen.findByRole('cell', { name: 'Data export' });
    expect(screen.queryByRole('button', { name: /^Retry/ })).toBeNull();
  });

  it('needs a reason, sends one request on a double click, then says so and reloads', async () => {
    let status: Item['status'] = 'processing';
    let answer = () => {};
    const api = fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/privacy/requests': () => queue(item({ status })),
      'POST /admin/privacy/requests/:id/retry': async () => {
        await new Promise<void>((resolve) => (answer = resolve));
        status = 'queued';
        return { status: 200, body: item({ status }) };
      },
    });
    renderApp('/privacy-requests');
    const { submit, note } = await openDialog();
    expect(submit.disabled).toBe(true);
    note('Ticket 6120');
    fireEvent.click(submit);
    await waitFor(() => expect(submit.disabled).toBe(true));
    expect(submit.textContent).toBe('Working…');
    fireEvent.click(submit);
    answer();

    expect(await screen.findByText('Export queued again.', { selector: '.notice' })).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByRole('cell', { name: 'Queued' })).toBeDefined();
    expect(api.writes()).toEqual([
      expect.objectContaining({
        path: `/admin/privacy/requests/${REQUEST_ID}/retry`,
        body: { reason: 'Privacy request: Ticket 6120' },
      }),
    ]);
  });

  it('shows a refusal in the dialog and reloads the list behind it', async () => {
    let status: Item['status'] = 'queued';
    fakeApi({
      'GET /admin/me': me('support'),
      'GET /admin/privacy/requests': () => queue(item({ status })),
      'POST /admin/privacy/requests/:id/retry': () => {
        status = 'ready';
        return {
          status: 409,
          body: {
            error: {
              code: 'privacy_request_not_retryable',
              message: 'Only an export that is past its due time and not ready yet can be retried.',
            },
          },
        };
      },
    });
    renderApp('/privacy-requests');
    const { dialog, submit, note } = await openDialog();
    note('Ticket 6120');
    fireEvent.click(submit);
    expect((await within(dialog).findByRole('alert')).textContent).toContain(
      'not ready yet can be retried',
    );
    await waitFor(() => expect(screen.queryByRole('button', { name: RETRY })).toBeNull());
  });
});

describe('A-10 audit log', () => {
  it('names a retry in words', async () => {
    fakeApi({
      'GET /admin/me': me('viewer'),
      'GET /admin/audit': {
        status: 200,
        body: {
          items: [
            {
              id: '0193a1b2-0000-7000-8000-0000000000a1',
              at: '2026-12-05T05:00:00.000Z',
              actorType: 'staff',
              actor: '0193a1b2-0000-7000-8000-0000000000d1',
              action: 'privacy_request.retry',
              targetUserId: USER_ID,
              reason: 'Privacy request: Ticket 6120',
            },
          ],
          nextCursor: null,
        },
      },
    });
    renderApp('/audit');
    expect(await screen.findByRole('cell', { name: 'Retried a data export' })).toBeDefined();
  });
});
