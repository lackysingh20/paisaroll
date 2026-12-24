import { revealUser } from '@paisaroll/contracts/admin';
import { describe, expect, it } from 'vitest';
import { HOUR_MS } from '../../src/core/clock';
import { useAdminHarness } from '../support/admin-harness';
import { expectContract } from '../support/harness';

// Owner, conflict log 107 H2: revealing personal data is limited to 30 an hour per staff member.
// Nothing else in admin-api is rate limited.
const h = useAdminHarness();
const REASON = 'Support ticket 4821: user cannot sign in';

async function reveal(as: { sub: string; email: string }, id: string) {
  return h.adminCall('POST', `/admin/users/${id}/reveal`, {
    as,
    body: { field: 'phone', reasonCode: 'support_request', reason: REASON },
  });
}

describe('A-03 reveal: 30 an hour per staff member (CL 107 H2)', () => {
  it('allows 30 in an hour, refuses the 31st with 429 and writes no audit row for it', async () => {
    const { user } = await h.signIn('+919876543210');
    const support = await h.addStaff('support');
    for (let i = 0; i < 30; i++) expect((await reveal(support, user.id)).status).toBe(200);

    const res = await reveal(support, user.id);

    expectContract(res, revealUser, 429);
    expect(res.body.error.code).toBe('rate_limited');
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(await h.auditRows('user.reveal')).toHaveLength(30);
  });

  it('counts each staff member separately', async () => {
    const { user } = await h.signIn('+919876543210');
    const first = await h.addStaff('support');
    const second = await h.addStaff('support');
    for (let i = 0; i < 30; i++) await reveal(first, user.id);
    expect((await reveal(first, user.id)).status).toBe(429);
    expect((await reveal(second, user.id)).status).toBe(200);
  });

  it('allows reveals again the next hour', async () => {
    const { user } = await h.signIn('+919876543210');
    const support = await h.addStaff('support');
    for (let i = 0; i < 30; i++) await reveal(support, user.id);
    expect((await reveal(support, user.id)).status).toBe(429);
    h.clock.advance(HOUR_MS);
    expect((await reveal(support, user.id)).status).toBe(200);
  });

  it('does not limit other admin actions', async () => {
    const { user } = await h.signIn('+919876543210');
    const support = await h.addStaff('support');
    for (let i = 0; i < 31; i++) {
      const res = await h.adminCall('GET', `/admin/users/${user.id}`, { as: support });
      expect(res.status).toBe(200);
    }
  });
});
