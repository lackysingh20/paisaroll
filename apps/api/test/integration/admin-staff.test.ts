import { createStaff, listStaff, updateStaff } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { eq, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { scoreLikeKeys, useAdminHarness } from '../support/admin-harness';
import { expectContract, uuid } from '../support/harness';

const h = useAdminHarness();
const REASON = 'New support hire, onboarding ticket 88';

/** Waits until some query in this database is blocked on a row lock (bounded: about 5 s). */
async function waitForLockWait() {
  for (let i = 0; i < 250; i++) {
    const { rows } = await h.db.execute<{ n: number }>(
      sql`select count(*)::int as n from pg_stat_activity
          where datname = current_database() and wait_event_type = 'Lock'`,
    );
    if (rows[0]!.n > 0) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('no query blocked on a lock');
}

function patch(as: { sub: string; email: string }, id: string, body: Record<string, unknown>) {
  return h.adminCall('PATCH', `/admin/staff/${id}`, { as, body: { reason: REASON, ...body } });
}

describe('A-11 GET /admin/staff', () => {
  it('lists every staff member with their role, oldest first, and whether they have signed in', async () => {
    const admin = await h.addStaff('admin');
    const pending = await h.addStaff('viewer', { bound: false });
    const off = await h.addStaff('support', { active: false });

    const res = await h.adminCall('GET', '/admin/staff', { as: admin });

    expectContract(res, listStaff, 200);
    expect(res.body.items).toEqual([
      {
        id: admin.id,
        email: admin.email,
        role: 'admin',
        active: true,
        signedIn: true,
        createdAt: expect.any(String),
        createdBy: 'test',
      },
      expect.objectContaining({ id: pending.id, role: 'viewer', signedIn: false, active: true }),
      expect.objectContaining({ id: off.id, role: 'support', active: false }),
    ]);
    expect(scoreLikeKeys(res.body)).toEqual([]);
    expect(JSON.stringify(res.body)).not.toContain('accounts.google.com');
    expect(await h.auditRows()).toHaveLength(0);
  });
});

describe('A-11 POST /admin/staff', () => {
  it('adds a staff member by email, who is bound at first sign-in, with one audit row', async () => {
    const admin = await h.addStaff('admin');

    const res = await h.adminCall('POST', '/admin/staff', {
      as: admin,
      body: { email: 'Meera.Iyer@PaisaRoll.com', role: 'support', reason: REASON },
    });

    expectContract(res, createStaff, 201);
    expect(res.body).toEqual({
      id: expect.any(String),
      email: 'Meera.Iyer@PaisaRoll.com',
      role: 'support',
      active: true,
      signedIn: false,
      createdAt: h.clock.now().toISOString(),
      createdBy: admin.email,
    });
    const audit = await h.auditRows('staff.create');
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      actorType: 'staff',
      actor: admin.id,
      targetUserId: null,
      reason: REASON,
      details: {
        requestId: res.headers.get('x-request-id'),
        staffId: res.body.id,
        role: 'support',
      },
    });
    // The audit log never holds personal data: the new person's email isn't in it.
    expect(JSON.stringify(audit).toLowerCase()).not.toContain('meera');

    const sub = `accounts.google.com:${uuid()}`;
    const me = await h.adminCall('GET', '/admin/me', {
      as: { sub, email: 'meera.iyer@paisaroll.com' },
    });
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ id: res.body.id, role: 'support' });
  });

  it('answers 409 staff_exists for an email already listed, ignoring case, and writes nothing', async () => {
    const admin = await h.addStaff('admin');
    await h.addStaff('viewer', { email: 'ravi@paisaroll.com' });

    const res = await h.adminCall('POST', '/admin/staff', {
      as: admin,
      body: { email: 'RAVI@paisaroll.com', role: 'admin', reason: REASON },
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('staff_exists');
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('needs a valid email, a role and a reason', async () => {
    const admin = await h.addStaff('admin');
    for (const body of [
      { email: 'not-an-email', role: 'viewer', reason: REASON },
      { email: 'a@paisaroll.com', role: 'owner', reason: REASON },
      { email: 'a@paisaroll.com', role: 'viewer' },
      { email: 'a@paisaroll.com', role: 'viewer', reason: 'short' },
    ]) {
      const res = await h.adminCall('POST', '/admin/staff', { as: admin, body });
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(await h.auditRows()).toHaveLength(0);
  });
});

describe('A-11 PATCH /admin/staff/{id}', () => {
  it("changes someone's role, with one audit row", async () => {
    const admin = await h.addStaff('admin');
    const viewer = await h.addStaff('viewer');

    const res = await patch(admin, viewer.id, { role: 'support' });

    expectContract(res, updateStaff, 200);
    expect(res.body).toMatchObject({ id: viewer.id, role: 'support', active: true });
    expect((await h.staffRow(viewer.id))?.role).toBe('support');
    const audit = await h.auditRows('staff.update');
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      actor: admin.id,
      targetUserId: null,
      reason: REASON,
      details: {
        requestId: res.headers.get('x-request-id'),
        staffId: viewer.id,
        role: 'support',
        active: true,
        previousRole: 'viewer',
        previousActive: true,
      },
    });
    expect(JSON.stringify(audit)).not.toContain(viewer.email);
  });

  it('switches someone off, which ends their access, and can switch them back on', async () => {
    const admin = await h.addStaff('admin');
    const support = await h.addStaff('support');

    const off = await patch(admin, support.id, { active: false });
    expectContract(off, updateStaff, 200);
    expect(off.body.active).toBe(false);
    expect((await h.adminCall('GET', '/admin/me', { as: support })).status).toBe(403);

    const on = await patch(admin, support.id, { active: true });
    expect(on.body.active).toBe(true);
    expect((await h.adminCall('GET', '/admin/me', { as: support })).status).toBe(200);
    expect(await h.auditRows('staff.update')).toHaveLength(2);
  });

  it('refuses a change to your own row (403) and writes nothing', async () => {
    const admin = await h.addStaff('admin');
    await h.addStaff('admin');
    const res = await patch(admin, admin.id, { role: 'viewer' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
    expect((await h.staffRow(admin.id))?.role).toBe('admin');
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('needs a role or an active switch, and a reason', async () => {
    const admin = await h.addStaff('admin');
    const viewer = await h.addStaff('viewer');
    expect((await patch(admin, viewer.id, {})).status).toBe(400);
    const noReason = await h.adminCall('PATCH', `/admin/staff/${viewer.id}`, {
      as: admin,
      body: { role: 'support' },
    });
    expect(noReason.status).toBe(400);
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('answers 404 for an unknown staff member', async () => {
    const admin = await h.addStaff('admin');
    const res = await patch(admin, uuid(), { role: 'viewer' });
    expect(res.status).toBe(404);
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('answers 409 last_admin when two admins demote each other at once', async () => {
    const a = await h.addStaff('admin');
    const b = await h.addStaff('admin');
    let pending: ReturnType<typeof h.adminCall> | undefined;
    // A demotes B, uncommitted. B (still an admin when its request starts) demotes A, waits on
    // B's row, and must be refused once A's change commits: no active admin would be left.
    await h.db.transaction(async (tx) => {
      await tx
        .update(schema.staffUsers)
        .set({ role: 'support' })
        .where(eq(schema.staffUsers.id, b.id));
      pending = patch(b, a.id, { role: 'viewer' });
      await waitForLockWait();
    });
    const res = await pending!;
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('last_admin');
    expect((await h.staffRow(a.id))?.role).toBe('admin');
    expect(await h.auditRows('staff.update')).toHaveLength(0);
  });
});
