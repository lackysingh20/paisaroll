/**
 * W-8: the first admin (lane W; orchestrator, 2026-12-24). Nothing else can create one: A-11 needs an
 * admin already. Run once per environment through `dist/bootstrap-admin.js`, with the email from the
 * job's env or secret. The row has no Google `sub` yet; the first IAP sign-in with that email binds
 * it (staff.ts `resolveStaff`, audited). Refuses, changing nothing, once an active admin exists, so a
 * second run is safe.
 */
import { schema, type Db } from '@paisaroll/db';
import { and, eq, sql } from 'drizzle-orm';

const { auditLog, staffUsers } = schema;

/** Any fixed key for pg_advisory_xact_lock: two runs at once can't both add an admin. */
const BOOTSTRAP_LOCK = 0x5041_4144; // "PAAD"

export type BootstrapResult =
  { created: true; staffId: string } | { created: false; reason: 'admin_exists' | 'email_taken' };

export async function bootstrapFirstAdmin(
  db: Db,
  at: Date,
  email: string,
): Promise<BootstrapResult> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${BOOTSTRAP_LOCK})`);
    const [admin] = await tx
      .select({ id: staffUsers.id })
      .from(staffUsers)
      .where(and(eq(staffUsers.role, 'admin'), eq(staffUsers.active, true)))
      .limit(1);
    if (admin) return { created: false, reason: 'admin_exists' } as const;
    const [taken] = await tx
      .select({ id: staffUsers.id })
      .from(staffUsers)
      .where(sql`lower(${staffUsers.email}) = lower(${email})`)
      .limit(1);
    if (taken) return { created: false, reason: 'email_taken' } as const;
    const [row] = await tx
      .insert(staffUsers)
      .values({ email, role: 'admin', active: true, createdBy: 'bootstrap', createdAt: at })
      .returning({ id: staffUsers.id });
    // No email in the audit row (data-model.md: details hold no personal data).
    await tx.insert(auditLog).values({
      at,
      actorType: 'system',
      actor: 'bootstrap-admin',
      action: 'staff.bootstrap',
      details: { staffId: row!.id, role: 'admin' },
    });
    return { created: true, staffId: row!.id } as const;
  });
}
