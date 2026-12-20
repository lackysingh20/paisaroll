import { findUser } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { useAdminHarness } from '../support/admin-harness';
import { expectContract, uuid } from '../support/harness';

const h = useAdminHarness();
const PHONE = '+919876543210';

/** A signed-up user with a name and email, and their invite code. */
async function member() {
  const signed = await h.signIn(PHONE);
  await h.call('PATCH', '/me', {
    token: signed.tokens.accessToken,
    body: { name: 'Asha Rao', email: 'asha.rao@gmail.com' },
  });
  const [row] = await h.db
    .select({ code: schema.users.referralCode })
    .from(schema.users)
    .where(eq(schema.users.id, signed.user.id));
  return { id: signed.user.id, inviteCode: row!.code };
}

const masked = (id: string) => ({
  id,
  phoneMasked: '+91 ••••• ••210',
  nameInitials: 'AR',
  createdAt: expect.any(String),
  status: 'active',
});

async function find(body: unknown) {
  const viewer = await h.addStaff('viewer');
  return h.adminCall('POST', '/admin/users/search', { as: viewer, body });
}

describe('A-01 POST /admin/users/search', () => {
  it.each(['+919876543210', '98765 43210', '+91 98765-43210', '098765 43210', '(98765) 43210'])(
    'finds a user by the number written as %s, normalised to E.164, masked',
    async (phone) => {
      const m = await member();
      const res = await find({ phone });
      expectContract(res, findUser, 200);
      expect(res.body).toEqual({ users: [masked(m.id)] });
      const text = JSON.stringify(res.body);
      for (const secret of ['9876543210', 'Asha', 'asha.rao']) expect(text).not.toContain(secret);
    },
  );

  it('finds a user by user ID, and by invite code in any case', async () => {
    const m = await member();
    for (const body of [
      { userId: m.id },
      { userId: m.id.toUpperCase() },
      { inviteCode: m.inviteCode },
      { inviteCode: ` ${m.inviteCode.toLowerCase()} ` },
    ]) {
      const res = await find(body);
      expectContract(res, findUser, 200);
      expect(res.body, JSON.stringify(body)).toEqual({ users: [masked(m.id)] });
    }
  });

  it('returns an empty list when nothing matches', async () => {
    await member();
    for (const body of [
      { phone: '9000000000' },
      { userId: uuid() },
      { inviteCode: 'ZZZZZZZZ' },
      { inviteCode: 'not-a-code!' },
    ]) {
      const res = await find(body);
      expectContract(res, findUser, 200);
      expect(res.body, JSON.stringify(body)).toEqual({ users: [] });
    }
  });

  it('has no partial search, and takes exactly one of phone, user ID or invite code', async () => {
    const m = await member();
    for (const body of [
      {},
      { phone: '543210' },
      { phone: '1234567890' },
      { phone: '+1 415 555 0100' },
      { phone: '98765' },
      { userId: 'not-a-uuid' },
      { phone: PHONE, userId: m.id },
      { userId: m.id, inviteCode: m.inviteCode },
    ]) {
      const res = await find(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.code).toBe('invalid_request');
    }
  });

  it('shows a deleted account by user ID with nothing to unmask', async () => {
    const m = await member();
    await h.db.update(schema.users).set({ status: 'deleted' }).where(eq(schema.users.id, m.id));
    const res = await find({ userId: m.id });
    expectContract(res, findUser, 200);
    expect(res.body.users).toEqual([expect.objectContaining({ id: m.id, status: 'deleted' })]);
    expect(res.body.users[0].phoneMasked).not.toContain('210');
  });

  it('is not audited, and keeps the number out of the logs', async () => {
    const m = await member();
    h.logs.lines.length = 0;
    await find({ phone: '98765 43210' });
    await find({ inviteCode: m.inviteCode });
    expect(await h.auditRows()).toHaveLength(0);
    const text = h.logs.lines.join('\n');
    expect(h.logs.lines.length).toBeGreaterThan(0);
    expect(text).not.toContain('9876543210');
    expect(text).not.toContain('98765 43210');
  });
});
