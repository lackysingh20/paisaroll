/**
 * W-8 (lane W; orchestrator, 2026-12-24): nothing created the first admin in `staff_users`. A
 * one-off run adds one admin by email, is idempotent, refuses once an admin exists, and is audited
 * without the email (data-model.md: audit details hold no personal data).
 */
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { bootstrapFirstAdmin } from '../../src/admin/bootstrap';
import { useAdminHarness } from '../support/admin-harness';

const h = useAdminHarness();
const AT = new Date('2026-12-24T03:30:00.000Z');
const EMAIL = 'owner@example.com';

const staff = () => h.db.select().from(schema.staffUsers);
const audit = () => h.db.select().from(schema.auditLog);

describe('W-8 first-admin bootstrap', () => {
  it('adds one active admin by email, unbound until first sign-in, and audits it as the system', async () => {
    const res = await bootstrapFirstAdmin(h.db, AT, EMAIL);
    expect(res).toMatchObject({ created: true });
    const rows = await staff();
    expect(rows).toEqual([
      expect.objectContaining({
        email: EMAIL,
        role: 'admin',
        active: true,
        sub: null,
        createdBy: 'bootstrap',
      }),
    ]);
    const logged = await audit();
    expect(logged).toEqual([
      expect.objectContaining({
        actorType: 'system',
        actor: 'bootstrap-admin',
        action: 'staff.bootstrap',
        details: { staffId: rows[0]!.id, role: 'admin' },
      }),
    ]);
    expect(JSON.stringify(logged)).not.toContain(EMAIL);
  });

  it('is idempotent: a second run changes nothing', async () => {
    await bootstrapFirstAdmin(h.db, AT, EMAIL);
    expect(await bootstrapFirstAdmin(h.db, AT, EMAIL)).toEqual({
      created: false,
      reason: 'admin_exists',
    });
    expect(await staff()).toHaveLength(1);
    expect(await audit()).toHaveLength(1);
  });

  it('refuses once any active admin exists, whatever the email', async () => {
    await h.addStaff('admin');
    expect(await bootstrapFirstAdmin(h.db, AT, 'someone-else@example.com')).toEqual({
      created: false,
      reason: 'admin_exists',
    });
    expect(await staff()).toHaveLength(1);
    expect(await audit()).toEqual([]);
  });

  it('refuses an email that already belongs to a staff member', async () => {
    const support = await h.addStaff('support');
    expect(await bootstrapFirstAdmin(h.db, AT, support.email.toUpperCase())).toEqual({
      created: false,
      reason: 'email_taken',
    });
    expect(await staff()).toHaveLength(1);
    expect(await audit()).toEqual([]);
  });
});
