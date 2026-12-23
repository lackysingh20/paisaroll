import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../../src/core/clock';
import { purgeLeftStaff } from '../../src/modules/privacy/purge';
import { useAdminHarness } from '../support/admin-harness';

// retention.md §3.1: staff rows are deactivated on leaving and deleted 3 years after (PROPOSED),
// so audit entries can still name the actor until then. A year is 365 days.
const h = useAdminHarness();
const REASON = 'Left the support team, ticket 5120';
const ago = (days: number) => new Date(h.clock.now().getTime() - days * DAY_MS);

async function row(id: string) {
  const [r] = await h.db.select().from(schema.staffUsers).where(eq(schema.staffUsers.id, id));
  return r;
}

async function patch(id: string, active: boolean) {
  const admin = await h.addStaff('admin');
  return h.adminCall('PATCH', `/admin/staff/${id}`, {
    as: admin,
    body: { active, reason: REASON },
  });
}

describe('staff_users.deactivated_at (A-11)', () => {
  it('is set when someone is switched off, and cleared when they are switched back on', async () => {
    const support = await h.addStaff('support');
    expect((await row(support.id))?.deactivatedAt).toBeNull();

    expect((await patch(support.id, false)).status).toBe(200);
    expect((await row(support.id))?.deactivatedAt).toEqual(h.clock.now());

    expect((await patch(support.id, true)).status).toBe(200);
    expect((await row(support.id))?.deactivatedAt).toBeNull();
  });

  it('keeps the first switch-off time when a role change follows', async () => {
    const support = await h.addStaff('support');
    await patch(support.id, false);
    const first = (await row(support.id))?.deactivatedAt;
    h.clock.advance(DAY_MS);
    const admin = await h.addStaff('admin');
    await h.adminCall('PATCH', `/admin/staff/${support.id}`, {
      as: admin,
      body: { role: 'viewer', reason: REASON },
    });
    expect((await row(support.id))?.deactivatedAt).toEqual(first);
  });
});

describe('retention: staff deleted 3 years after leaving', () => {
  it('deletes staff switched off more than 3 years ago, and no one else', async () => {
    const gone = await h.addStaff('support', { active: false });
    const recent = await h.addStaff('support', { active: false });
    const current = await h.addStaff('viewer');
    await h.db
      .update(schema.staffUsers)
      .set({ deactivatedAt: ago(3 * 365 + 1) })
      .where(eq(schema.staffUsers.id, gone.id));
    await h.db
      .update(schema.staffUsers)
      .set({ deactivatedAt: ago(3 * 365 - 1) })
      .where(eq(schema.staffUsers.id, recent.id));

    expect(await purgeLeftStaff(h.deps)).toBe(1);
    expect(await row(gone.id)).toBeUndefined();
    expect(await row(recent.id)).toBeDefined();
    expect(await row(current.id)).toBeDefined();
  });
});
