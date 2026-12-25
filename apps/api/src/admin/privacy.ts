import { schema } from '@paisaroll/db';
import { and, asc, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { DbOrTx } from '../core/db';
import { errors } from '../core/errors';
import { pageOfList, type PageRequest } from '../core/paging';
import {
  consentVersions,
  liveConfig,
  type ConsentTypeName,
} from '../modules/config/config-service';
import { currentConsents, recordConsents } from '../modules/consents/consent-service';
import { buildExport } from '../modules/privacy';
import { writeAudit } from './audit';
import type { AdminDeps } from './deps';
import { adminErrors, type StaffContext } from './http';
import { decodeCursor, pageOf, PG_TIMESTAMP, UUID } from './paging';
import type { StaffAction } from './users';

const { privacyRequests, auditLog, users } = schema;
type Status = (typeof schema.privacyRequestStatus.enumValues)[number];

/**
 * Requests whose clock is still running: an export not yet ready (72 hours) or a deletion not yet
 * run (30 days). PROPOSED default for A-05 (WS-10 status, open question 9); any single status
 * can still be asked for.
 */
export const OPEN_STATUSES: readonly Status[] = ['queued', 'processing', 'scheduled'];

const isStatus = (s: string): s is Status =>
  (schema.privacyRequestStatus.enumValues as readonly string[]).includes(s);

/** The contract's `AdminPrivacyRequest`. */
const toItem = (
  r: Pick<
    typeof privacyRequests.$inferSelect,
    | 'id'
    | 'userId'
    | 'kind'
    | 'status'
    | 'requestedAt'
    | 'dueAt'
    | 'completedAt'
    | 'downloadExpiresAt'
  >,
) => ({
  id: r.id,
  userId: r.userId,
  kind: r.kind,
  status: r.status,
  requestedAt: r.requestedAt.toISOString(),
  dueBy: r.dueAt.toISOString(),
  completedAt: r.completedAt?.toISOString() ?? null,
  downloadExpiresAt: r.downloadExpiresAt?.toISOString() ?? null,
});

/** A-05: oldest due first (PRD §13.5). */
export async function listPrivacyRequests(
  deps: AdminDeps,
  query: { limit: number; cursor?: string; kind?: 'export' | 'delete'; status?: string },
) {
  if (query.status !== undefined && !isStatus(query.status)) throw errors.invalidRequest();
  const where: (SQL | undefined)[] = [
    query.status
      ? eq(privacyRequests.status, query.status)
      : inArray(privacyRequests.status, [...OPEN_STATUSES]),
    query.kind ? eq(privacyRequests.kind, query.kind) : undefined,
  ];
  if (query.cursor) {
    const [due, id] = decodeCursor(query.cursor, [PG_TIMESTAMP, UUID]);
    where.push(
      sql`(${privacyRequests.dueAt}, ${privacyRequests.id}) > (${due}::timestamptz, ${id}::uuid)`,
    );
  }
  const rows = await deps.db
    .select({
      id: privacyRequests.id,
      userId: privacyRequests.userId,
      kind: privacyRequests.kind,
      status: privacyRequests.status,
      requestedAt: privacyRequests.requestedAt,
      dueAt: privacyRequests.dueAt,
      completedAt: privacyRequests.completedAt,
      downloadExpiresAt: privacyRequests.downloadExpiresAt,
      dueKey: sql<string>`${privacyRequests.dueAt}::text`,
    })
    .from(privacyRequests)
    .where(and(...where))
    .orderBy(asc(privacyRequests.dueAt), asc(privacyRequests.id))
    .limit(query.limit + 1);
  return pageOf(rows, query.limit, toItem, (r) => [r.dueKey, r.id]);
}

/**
 * A-05 retry (conflict log 88): puts an export that is past its due time, and still `queued` or
 * `processing`, back in the queue, then starts building it without waiting (owner, 2026-12-22;
 * conflict log 91). If that build fails, the hourly `privacy-requests` job tries again. The due time
 * stays: it is the limit promised to the user. Anything else is 409 `privacy_request_not_retryable`.
 *
 * The row lock makes a double click, or a build finishing at the same moment, take turns.
 * PROPOSED: a repeat of the latest retry (same staff, same reason) while the export is still queued
 * changes nothing, so it returns the same answer without a second audit row.
 */
export async function retryPrivacyRequest(deps: AdminDeps, id: string, action: StaffAction) {
  const item = await requeueExport(deps, id, action);
  // After the commit, so the build sees the queued row. It logs its own failures and never throws.
  void buildExport(deps, id);
  return item;
}

async function requeueExport(deps: AdminDeps, id: string, action: StaffAction) {
  return deps.db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(privacyRequests)
      .where(eq(privacyRequests.id, id))
      .for('update')
      .limit(1);
    if (!row) throw errors.notFound();
    const at = deps.clock.now();
    const waiting = row.status === 'queued' || row.status === 'processing';
    if (row.kind !== 'export' || !waiting || row.dueAt >= at) {
      throw adminErrors.privacyRequestNotRetryable();
    }
    if (row.status === 'queued') {
      const [last] = await tx
        .select({ actor: auditLog.actor, reason: auditLog.reason })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.targetUserId, row.userId),
            eq(auditLog.action, 'privacy_request.retry'),
            sql`${auditLog.details}->>'privacyRequestId' = ${id}`,
          ),
        )
        .orderBy(desc(auditLog.at), desc(auditLog.id))
        .limit(1);
      if (last?.actor === action.staff.id && last.reason === action.reason) return toItem(row);
    } else {
      await tx.update(privacyRequests).set({ status: 'queued' }).where(eq(privacyRequests.id, id));
    }
    await writeAudit(tx, {
      ...action,
      action: 'privacy_request.retry',
      at,
      targetUserId: row.userId,
      details: { privacyRequestId: id, from: row.status },
    });
    return toItem({ ...row, status: 'queued' });
  });
}

async function requestOf(db: DbOrTx, id: string) {
  const [row] = await db
    .select({ id: privacyRequests.id, userId: privacyRequests.userId })
    .from(privacyRequests)
    .where(eq(privacyRequests.id, id))
    .limit(1);
  if (!row) throw errors.notFound();
  return row;
}

/**
 * A-05 notes, oldest first. PROPOSED (open question 7): a note is a `privacy_request.note` audit
 * row, its text in `reason`; there is no notes table. Staff are told not to type personal data.
 */
export async function listPrivacyNotes(deps: AdminDeps, id: string, page: PageRequest) {
  const request = await requestOf(deps.db, id);
  const all = await deps.db
    .select({ id: auditLog.id, at: auditLog.at, actor: auditLog.actor, note: auditLog.reason })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.targetUserId, request.userId),
        eq(auditLog.action, 'privacy_request.note'),
        sql`${auditLog.details}->>'privacyRequestId' = ${id}`,
      ),
    );
  const { rows, nextCursor } = pageOfList(all, page, ['asc', 'asc'], (r) => [
    r.at.toISOString(),
    r.id,
  ]);
  return {
    nextCursor,
    items: rows.map((r) => ({
      id: r.id,
      at: r.at.toISOString(),
      actor: `staff:${r.actor}`,
      note: r.note ?? '',
    })),
  };
}

/** A-05: adds a note to a privacy request. The note is its own audit row. */
export async function addPrivacyNote(
  deps: AdminDeps,
  id: string,
  note: string,
  action: { staff: StaffContext; requestId: string },
) {
  return deps.db.transaction(async (tx) => {
    const request = await requestOf(tx, id);
    const at = deps.clock.now();
    const auditId = await writeAudit(tx, {
      ...action,
      action: 'privacy_request.note',
      at,
      targetUserId: request.userId,
      reason: note,
      details: { privacyRequestId: id },
    });
    return { id: auditId, at: at.toISOString(), actor: `staff:${action.staff.id}`, note };
  });
}

/** These end only with account deletion (consents §4.9; admin contract). */
const ENDS_WITH_DELETION: readonly ConsentTypeName[] = ['terms_privacy', 'account_updates'];
const PHASE_2: readonly ConsentTypeName[] = ['credit_bureau', 'lender_sharing'];

/**
 * A-05: records a withdrawal a verified user asked support for (consents §6, §8), through WS2's
 * consent ledger: a `withdrawn` row with `actor = staff:<id>` and `surface = admin`, plus one
 * audit row with the ticket reference. Staff never grant consent. Besides the contract's two
 * required consents, the same types the app refuses are refused here: statement processing
 * (asked on every upload) and the Phase 2 types while partner products are off.
 */
export async function withdrawConsent(
  deps: AdminDeps,
  userId: string,
  type: ConsentTypeName,
  ticketRef: string,
  action: StaffAction,
) {
  if (ENDS_WITH_DELETION.includes(type)) {
    throw errors.consentNotChangeable('These end only when the account is deleted.');
  }
  if (type === 'statement_processing') {
    throw errors.consentNotChangeable('This is asked each time the user uploads a statement.');
  }
  await deps.db.transaction(async (tx) => {
    const [user] = await tx
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!user || user.status === 'deleted') throw errors.notFound();
    if (PHASE_2.includes(type) && (await liveConfig(tx))?.flags.partnerProductsEnabled !== true) {
      throw errors.consentNotChangeable("This isn't available yet.");
    }
    const current = (await currentConsents(tx, userId)).find((r) => r.type === type);
    const documentVersion = current?.documentVersion ?? (await consentVersions(tx))[type];
    if (!documentVersion) throw errors.configUnavailable();
    const at = deps.clock.now();
    const [row] = await recordConsents(
      tx,
      userId,
      [{ type, status: 'withdrawn', documentVersion, locale: current?.locale ?? 'en' }],
      {
        installId: null,
        appVersion: null,
        ip: null,
        at,
        actor: `staff:${action.staff.id}`,
        surface: 'admin',
        requestId: action.requestId,
      },
    );
    await writeAudit(tx, {
      ...action,
      action: 'consent.withdraw',
      at,
      targetUserId: userId,
      details: { type, ticketRef, consentId: row!.id },
    });
  });
}
