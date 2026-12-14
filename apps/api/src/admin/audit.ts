import { schema } from '@paisaroll/db';
import type { DbOrTx } from '../core/db';
import type { StaffContext } from './http';

const { auditLog } = schema;

/** Every action admin-api writes to `audit_log`. */
export type AuditAction = 'staff.bind' | 'user.reveal' | 'user.sessions.revoke' | 'user.otp.unlock';

/**
 * One audit row, written in the caller's transaction so the change and its record commit
 * together. `actor` is the staff ID. `details` holds non-personal facts only: never a phone
 * number, name, email, code, amount or token (data-model.md; auth-sessions §8).
 */
export async function writeAudit(
  tx: DbOrTx,
  entry: {
    staff: StaffContext;
    action: AuditAction;
    requestId: string;
    at: Date;
    targetUserId?: string | null;
    reason?: string | null;
    details?: Record<string, string | number | boolean>;
  },
): Promise<string> {
  const [row] = await tx
    .insert(auditLog)
    .values({
      at: entry.at,
      actorType: 'staff',
      actor: entry.staff.id,
      action: entry.action,
      targetUserId: entry.targetUserId ?? null,
      reason: entry.reason ?? null,
      details: { requestId: entry.requestId, ...entry.details },
    })
    .returning({ id: auditLog.id });
  if (!row) throw new Error('audit insert returned nothing');
  return row.id;
}
