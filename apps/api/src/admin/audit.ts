import { schema } from '@paisaroll/db';
import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import type { DbOrTx } from '../core/db';
import type { AdminDeps } from './deps';
import type { StaffContext } from './http';
import { decodeCursor, pageOf, PG_TIMESTAMP, UUID } from './paging';

const { auditLog } = schema;

/** Every action admin-api writes to `audit_log`. */
export type AuditAction =
  | 'staff.bind'
  | 'user.reveal'
  | 'user.sessions.revoke'
  | 'user.otp.unlock'
  | 'config.publish'
  | 'content.save'
  | 'coins.adjust'
  | 'referral.decide'
  | 'staff.create'
  | 'staff.update'
  | 'privacy_request.note'
  | 'consent.withdraw'
  | 'content.publish'
  | 'content.rollback';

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

/**
 * A-10: newest first, filtered by target user or actor. `details` is never returned: it holds the
 * request ID and other internals, not something staff need on screen. Reading the log is not
 * itself audited.
 */
export async function listAudit(
  deps: AdminDeps,
  query: { limit: number; cursor?: string; targetUserId?: string; actor?: string },
) {
  const where: (SQL | undefined)[] = [
    query.targetUserId ? eq(auditLog.targetUserId, query.targetUserId) : undefined,
    query.actor ? eq(auditLog.actor, query.actor) : undefined,
  ];
  if (query.cursor) {
    const [at, id] = decodeCursor(query.cursor, [PG_TIMESTAMP, UUID]);
    where.push(sql`(${auditLog.at}, ${auditLog.id}) < (${at}::timestamptz, ${id}::uuid)`);
  }
  const rows = await deps.db
    .select({
      id: auditLog.id,
      at: auditLog.at,
      atKey: sql<string>`${auditLog.at}::text`,
      actorType: auditLog.actorType,
      actor: auditLog.actor,
      action: auditLog.action,
      targetUserId: auditLog.targetUserId,
      reason: auditLog.reason,
    })
    .from(auditLog)
    .where(and(...where))
    .orderBy(desc(auditLog.at), desc(auditLog.id))
    .limit(query.limit + 1);
  return pageOf(
    rows,
    query.limit,
    ({ atKey: _key, at, ...rest }) => ({ ...rest, at: at.toISOString() }),
    (r) => [r.atKey, r.id],
  );
}
