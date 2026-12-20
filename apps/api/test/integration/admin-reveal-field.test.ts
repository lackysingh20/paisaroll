import { revealUser } from '@paisaroll/contracts/admin';
import { describe, expect, it } from 'vitest';
import { useAdminHarness } from '../support/admin-harness';
import { expectContract } from '../support/harness';

const h = useAdminHarness();
const PHONE = '+919876543210';
const REASON = 'Support ticket 4821: user cannot sign in';

async function member(profile: { name?: string; email?: string } = {}) {
  const signed = await h.signIn(PHONE);
  if (Object.keys(profile).length > 0) {
    await h.call('PATCH', '/me', { token: signed.tokens.accessToken, body: profile });
  }
  return signed.user.id;
}

describe('A-03 reveal one field, with a reason code', () => {
  it.each([
    ['phone', 'support_request', { phone: PHONE }],
    ['email', 'privacy_request', { email: 'asha.rao@gmail.com' }],
    ['name', 'fraud_review', { name: 'Asha Rao' }],
    ['phone', 'other', { phone: PHONE }],
  ] as const)(
    'reveals only the %s (%s) and audits the field and reason code',
    async (field, reasonCode, expected) => {
      const id = await member({ name: 'Asha Rao', email: 'asha.rao@gmail.com' });
      const support = await h.addStaff('support');
      const res = await h.adminCall('POST', `/admin/users/${id}/reveal`, {
        as: support,
        body: { field, reasonCode, reason: REASON },
      });
      expectContract(res, revealUser, 200);
      expect(res.body).toEqual(expected);

      const rows = await h.auditRows();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        actor: support.id,
        action: 'user.reveal',
        targetUserId: id,
        reason: REASON,
      });
      expect(rows[0]!.details).toEqual({
        requestId: res.headers.get('x-request-id'),
        fields: field,
        reasonCode,
      });
      const text = JSON.stringify(rows[0]);
      for (const secret of ['9876543210', 'Asha', 'asha.rao']) expect(text).not.toContain(secret);
    },
  );

  it('answers null for a field the member never gave, and still audits the attempt', async () => {
    const id = await member();
    const support = await h.addStaff('support');
    const res = await h.adminCall('POST', `/admin/users/${id}/reveal`, {
      as: support,
      body: { field: 'email', reasonCode: 'support_request', reason: REASON },
    });
    expectContract(res, revealUser, 200);
    expect(res.body).toEqual({ email: null });
    const [row] = await h.auditRows('user.reveal');
    expect(row!.details).toMatchObject({ fields: '', reasonCode: 'support_request' });
  });

  it('refuses an unknown field or reason code, and audits nothing', async () => {
    const id = await member({ name: 'Asha Rao' });
    const support = await h.addStaff('support');
    for (const body of [
      { field: 'address', reasonCode: 'other', reason: REASON },
      { field: 'phone', reasonCode: 'curiosity', reason: REASON },
      { field: 'phone', reasonCode: 'other' },
    ]) {
      const res = await h.adminCall('POST', `/admin/users/${id}/reveal`, { as: support, body });
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('is refused to a viewer', async () => {
    const id = await member();
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('POST', `/admin/users/${id}/reveal`, {
      as: viewer,
      body: { field: 'phone', reasonCode: 'support_request', reason: REASON },
    });
    expect(res.status).toBe(403);
    expect(await h.auditRows()).toHaveLength(0);
  });
});
