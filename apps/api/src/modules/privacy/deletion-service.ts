import { schema } from '@paisaroll/db';
import { and, desc, eq } from 'drizzle-orm';
import { DAY_MS, istDayStart } from '../../core/clock';
import type { DbOrTx, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import { errorFields } from '../../core/logger';
import { PRIVACY_POLICY } from '../../core/policy';
import { revokeSessions } from '../devices/device-service';

const { privacyRequests, users, devices, auditLog } = schema;

export type PrivacyRequestRow = typeof privacyRequests.$inferSelect;
/** Where the request came from (retention.md §7.1); `system` is the under-18 rule. */
export type DeletionSurface = 'app' | 'web' | 'system';
export type DeletionReason = 'user' | 'under_18';

export interface DeletionContext {
  surface: DeletionSurface;
  reason: DeletionReason;
  /** The HTTP request id, when there is one. */
  requestId: string | null;
  at: Date;
}

/** 00:00 IST on day 30, day 0 being the day of the request (retention.md §7.5, C3 PROPOSED). */
export function deletionDueAt(at: Date): Date {
  return new Date(istDayStart(at).getTime() + PRIVACY_POLICY.deletionWaitDays * DAY_MS);
}

export function toDeletionDto(row: PrivacyRequestRow) {
  return {
    id: row.id,
    status: row.status as 'scheduled' | 'cancelled' | 'completed',
    requestedAt: row.requestedAt.toISOString(),
    scheduledFor: row.dueAt.toISOString(),
  };
}

async function openDeletion(db: DbOrTx, userId: string) {
  const [row] = await db
    .select()
    .from(privacyRequests)
    .where(
      and(
        eq(privacyRequests.userId, userId),
        eq(privacyRequests.kind, 'delete'),
        eq(privacyRequests.status, 'scheduled'),
      ),
    )
    .orderBy(desc(privacyRequests.requestedAt))
    .limit(1);
  return row ?? null;
}

/** Serialises deletion start, cancel and erasure for one user. */
export async function lockUser(tx: Tx, userId: string) {
  const [row] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, userId))
    .for('update')
    .limit(1);
  if (!row) throw errors.unauthorized();
}

/**
 * For WS6's notification dispatcher (WS6 request b): the waiting deletion's date, or null when
 * none is waiting (cancelled overnight, or already erased). A held-over N05 is skipped then.
 */
export async function pendingDeletion(
  db: DbOrTx,
  userId: string,
): Promise<{ scheduledFor: Date } | null> {
  const open = await openDeletion(db, userId);
  return open ? { scheduledFor: open.dueAt } : null;
}

/**
 * Day 0 of account deletion (retention.md §7.2), inside the caller's transaction: the request row,
 * `deletion_scheduled`, every session revoked and every push token cleared. Asking again while one
 * is waiting returns the waiting request, with `created` false.
 */
export async function startDeletion(
  tx: Tx,
  userId: string,
  ctx: DeletionContext,
): Promise<{ row: PrivacyRequestRow; created: boolean }> {
  await lockUser(tx, userId);
  const open = await openDeletion(tx, userId);
  if (open) return { row: open, created: false };
  const [row] = await tx
    .insert(privacyRequests)
    .values({
      userId,
      kind: 'delete',
      status: 'scheduled',
      requestedAt: ctx.at,
      dueAt: deletionDueAt(ctx.at),
    })
    .returning();
  await tx
    .update(users)
    .set({ status: 'deletion_scheduled', updatedAt: ctx.at })
    .where(eq(users.id, userId));
  await revokeSessions(tx, { userId }, 'deletion_requested', ctx.at);
  await tx
    .update(devices)
    .set({ active: false, expoPushToken: null })
    .where(eq(devices.userId, userId));
  await tx.insert(auditLog).values({
    at: ctx.at,
    actorType: 'system',
    actor: 'api',
    action: 'privacy.deletion_requested',
    targetUserId: userId,
    reason: ctx.reason,
    details: {
      privacyRequestId: row!.id,
      surface: ctx.surface,
      reason: ctx.reason,
      ...(ctx.requestId ? { requestId: ctx.requestId } : {}),
    },
  });
  return { row: row!, created: true };
}

/**
 * After a deletion starts and commits (every surface): log it, then N05, the deletion notice
 * (notifications.md §2.1; WS2 Q3 ruling). A waiting request asked for again sends nothing. The
 * notice never fails the request: a failure is logged.
 */
export async function afterDeletionStarted(
  deps: AppDeps,
  started: { row: PrivacyRequestRow; created: boolean },
  surface: DeletionSurface,
  reason: DeletionReason,
) {
  const { row, created } = started;
  logScheduled(deps, row.userId, surface, reason);
  if (!created) return;
  try {
    await deps.deletionNotice(deps, row.userId, { scheduledFor: row.dueAt });
  } catch (err) {
    deps.logger.error(
      { code: 'deletion_notice_failed', user_id: row.userId, ...errorFields(err) },
      'deletion notice (N05) failed',
    );
  }
}

/** "Keep my account" during the wait (retention.md §7.5). 404 when nothing is waiting. */
export async function cancelDeletion(deps: AppDeps, userId: string, requestId: string | null) {
  const at = deps.clock.now();
  const row = await deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const open = await openDeletion(tx, userId);
    if (!open) throw errors.notFound();
    const [cancelled] = await tx
      .update(privacyRequests)
      .set({ status: 'cancelled', completedAt: at })
      .where(eq(privacyRequests.id, open.id))
      .returning();
    await tx.update(users).set({ status: 'active', updatedAt: at }).where(eq(users.id, userId));
    await tx.insert(auditLog).values({
      at,
      actorType: 'system',
      actor: 'api',
      action: 'privacy.deletion_cancelled',
      targetUserId: userId,
      details: { privacyRequestId: open.id, ...(requestId ? { requestId } : {}) },
    });
    return cancelled!;
  });
  deps.logger.info({ code: 'deletion_cancelled', user_id: userId }, 'account deletion cancelled');
  return row;
}

/**
 * The hook WS6 calls when an existing account says it is under 18 (consents.md §9; PRD §4.10
 * rule 12). Same signature as WS6's placeholder. Runs in its own transaction.
 */
export async function requestDeletion(deps: AppDeps, userId: string, reason: 'under_18') {
  const at = deps.clock.now();
  const started = await deps.db.transaction((tx) =>
    startDeletion(tx, userId, { surface: 'system', reason, requestId: null, at }),
  );
  await afterDeletionStarted(deps, started, 'system', reason);
  return toDeletionDto(started.row);
}

export function logScheduled(
  deps: Pick<AppDeps, 'logger'>,
  userId: string,
  surface: DeletionSurface,
  reason: DeletionReason,
) {
  deps.logger.info(
    { code: 'deletion_scheduled', user_id: userId, surface, reason },
    'account deletion scheduled',
  );
}
