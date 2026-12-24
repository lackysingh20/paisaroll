import { schema } from '@paisaroll/db';
import { and, desc, eq, gte, lt, sql, type SQL } from 'drizzle-orm';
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
  | 'config.key.change'
  | 'content.save'
  | 'coins.adjust'
  | 'referral.decide'
  | 'staff.create'
  | 'staff.update'
  | 'privacy_request.note'
  | 'privacy_request.retry'
  | 'consent.withdraw'
  | 'content.publish'
  | 'content.rollback'
  | 'audit.export';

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

/** A-10 filters (contract `AuditFilters`): exact action; `from` inclusive, `to` exclusive. */
type AuditFilters = {
  targetUserId?: string;
  actor?: string;
  action?: string;
  from?: string;
  to?: string;
};

function filtersOf(query: AuditFilters): (SQL | undefined)[] {
  return [
    query.targetUserId ? eq(auditLog.targetUserId, query.targetUserId) : undefined,
    query.actor ? eq(auditLog.actor, query.actor) : undefined,
    query.action ? eq(auditLog.action, query.action) : undefined,
    query.from ? gte(auditLog.at, new Date(query.from)) : undefined,
    query.to ? lt(auditLog.at, new Date(query.to)) : undefined,
  ];
}

/**
 * `nulls last` is how `audit_log_at_idx` is sorted: without it Postgres sorts the whole log for each
 * page. `at` is never null.
 */
const NEWEST_FIRST = [sql`${auditLog.at} desc nulls last`, desc(auditLog.id)];

const entryColumns = {
  id: auditLog.id,
  at: auditLog.at,
  actorType: auditLog.actorType,
  actor: auditLog.actor,
  action: auditLog.action,
  targetUserId: auditLog.targetUserId,
  reason: auditLog.reason,
};

/**
 * A-10: newest first, filtered by target user, actor, action and date. `details` is never
 * returned: it holds the request ID and other internals, not something staff need on screen.
 * Reading the log is not itself audited.
 */
export async function listAudit(
  deps: AdminDeps,
  query: AuditFilters & { limit: number; cursor?: string },
) {
  const where = filtersOf(query);
  if (query.cursor) {
    const [at, id] = decodeCursor(query.cursor, [PG_TIMESTAMP, UUID]);
    where.push(sql`(${auditLog.at}, ${auditLog.id}) < (${at}::timestamptz, ${id}::uuid)`);
  }
  const rows = await deps.db
    .select({ ...entryColumns, atKey: sql<string>`${auditLog.at}::text` })
    .from(auditLog)
    .where(and(...where))
    .orderBy(...NEWEST_FIRST)
    .limit(query.limit + 1);
  return pageOf(
    rows,
    query.limit,
    ({ atKey: _key, at, ...rest }) => ({ ...rest, at: at.toISOString() }),
    (r) => [r.atKey, r.id],
  );
}

/** The export's row cap (contract `exportAudit`: "at most 10,000 rows"; PROPOSED). */
export const AUDIT_EXPORT_MAX_ROWS = 10_000;

const CSV_HEADER = ['id', 'at', 'actor_type', 'actor', 'action', 'target_user_id', 'reason'];

/**
 * One CSV field. A value a spreadsheet would read as a formula (leading `=`, `+`, `-`, `@`, tab
 * or carriage return) gets a leading `'` (OWASP CSV injection); quotes, commas and line breaks
 * are quoted.
 */
function csvField(value: string | null): string {
  let v = value ?? '';
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[",\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v;
}

/**
 * A-10 export (admin only, PROPOSED): the filtered log as CSV, newest first, at most
 * `AUDIT_EXPORT_MAX_ROWS` rows. The export writes its own `audit.export` row with the row count,
 * whether it was cut short, and the filters used (IDs, action names and dates only).
 */
export async function exportAudit(
  deps: AdminDeps,
  query: AuditFilters,
  ctx: { staff: StaffContext; requestId: string },
): Promise<string> {
  return deps.db.transaction(async (tx) => {
    const rows = await tx
      .select(entryColumns)
      .from(auditLog)
      .where(and(...filtersOf(query)))
      .orderBy(...NEWEST_FIRST)
      .limit(AUDIT_EXPORT_MAX_ROWS + 1);
    const truncated = rows.length > AUDIT_EXPORT_MAX_ROWS;
    const kept = truncated ? rows.slice(0, AUDIT_EXPORT_MAX_ROWS) : rows;
    const filters = Object.fromEntries(
      Object.entries(query).filter((e): e is [string, string] => typeof e[1] === 'string'),
    );
    await writeAudit(tx, {
      staff: ctx.staff,
      action: 'audit.export',
      requestId: ctx.requestId,
      at: deps.clock.now(),
      details: { ...filters, rows: kept.length, truncated },
    });
    const lines = kept.map((r) =>
      [r.id, r.at.toISOString(), r.actorType, r.actor, r.action, r.targetUserId, r.reason]
        .map(csvField)
        .join(','),
    );
    return [CSV_HEADER.join(','), ...lines].join('\r\n') + '\r\n';
  });
}
