import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { StaffRole } from '../src/api/client';
import { fakeApi, me, renderApp, USER_ID } from './support';

/**
 * Only an admin approves a held referral (owner decision J5, engine-spec §12.5). Support still
 * reviews and rejects. The console hides what a role can't do.
 */
const referral = {
  id: '0193a1b2-0000-7000-8000-0000000000aa',
  referrerId: USER_ID,
  friendId: '0193a1b2-0000-7000-8000-0000000000bb',
  status: 'pending_review',
  flags: ['integrity_failed'],
  referrerMonthCount: 0,
  createdAt: '2026-12-05T04:30:00.000Z',
};

async function openReview(role: StaffRole) {
  const api = fakeApi({
    'GET /admin/me': me(role),
    'GET /admin/referrals/review': { status: 200, body: { items: [referral], nextCursor: null } },
    'POST /admin/referrals/:id/decision': {
      status: 200,
      body: { ...referral, status: 'rejected' },
    },
  });
  renderApp('/referrals/review');
  fireEvent.click(await screen.findByRole('button', { name: 'Review' }));
  return { api, dialog: within(await screen.findByRole('dialog', { name: 'Review referral' })) };
}

describe('A-07: only an admin is offered Approve (J5)', () => {
  it('offers an admin both decisions', async () => {
    const { dialog } = await openReview('admin');
    expect(dialog.getAllByRole('radio').map((r) => r.closest('label')!.textContent)).toEqual([
      'Approve',
      'Reject',
    ]);
  });

  it('offers support Reject only, already chosen', async () => {
    const { dialog } = await openReview('support');
    expect(dialog.queryByText('Approve')).toBeNull();
    expect(dialog.getAllByRole('radio')).toHaveLength(1);
    expect((dialog.getByRole('radio', { name: 'Reject' }) as HTMLInputElement).checked).toBe(true);
  });

  it('lets support reject with a reason', async () => {
    const { api, dialog } = await openReview('support');
    fireEvent.change(dialog.getByLabelText(/Note/), { target: { value: 'Same phone' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Reject' }));
    expect(await screen.findByText('Referral rejected.', { selector: '.notice' })).toBeDefined();
    expect(api.writes().map((w) => w.body)).toEqual([
      { decision: 'reject', reason: 'Fraud review: Same phone' },
    ]);
  });
});
