import { schema } from '@paisaroll/db';
import { and, asc, desc, eq, gt, inArray, lte, or } from 'drizzle-orm';
import { DAY_MS, HOUR_MS } from '../../core/clock';
import type { DbOrTx, Tx } from '../../core/db';
import type { Clock } from '../../core/clock';
import type { JobDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import { errorFields, type Logger } from '../../core/logger';
import { PRIVACY_POLICY } from '../../core/policy';
import type { ExportStore } from '../../core/storage';
import { liveConfig } from '../config/config-service';
import { lockUser, type PrivacyRequestRow } from './deletion-service';
import { buildExportDocument } from './export-document';

const { privacyRequests, users, auditLog } = schema;

/** The file name the download link gives the browser or the phone. */
export const EXPORT_FILE_NAME = 'paisaroll-data.json';
/** How many exports one run builds, and how many it expires; the rest wait for the next run. */
const BATCH = 100;

/** A positive number from the live config, or the policy default. */
async function configNumber(db: DbOrTx, key: string, fallback: number) {
  const v = (await liveConfig(db))?.values[key];
  return typeof v === 'number' && v > 0 ? v : fallback;
}

/** Queued or being built, or ready and still downloadable: "one at a time" (prd-v1.md PQ-50). */
async function openExport(db: DbOrTx, userId: string, at: Date) {
  const [row] = await db
    .select()
    .from(privacyRequests)
    .where(
      and(
        eq(privacyRequests.userId, userId),
        eq(privacyRequests.kind, 'export'),
        or(
          inArray(privacyRequests.status, ['queued', 'processing']),
          and(eq(privacyRequests.status, 'ready'), gt(privacyRequests.downloadExpiresAt, at)),
        ),
      ),
    )
    .orderBy(desc(privacyRequests.requestedAt))
    .limit(1);
  return row ?? null;
}

/**
 * Queues an export, ready within `export.ready_hours` (retention.md §8). Asking again while one is
 * open returns the open one (PROPOSED, PQ-50).
 */
export async function startExport(
  tx: Tx,
  userId: string,
  ctx: { at: Date; requestId: string | null },
) {
  await lockUser(tx, userId);
  const open = await openExport(tx, userId, ctx.at);
  if (open) return open;
  const readyHours = await configNumber(tx, 'export.ready_hours', PRIVACY_POLICY.exportReadyHours);
  const [row] = await tx
    .insert(privacyRequests)
    .values({
      userId,
      kind: 'export',
      status: 'queued',
      requestedAt: ctx.at,
      dueAt: new Date(ctx.at.getTime() + readyHours * HOUR_MS),
    })
    .returning();
  await tx.insert(auditLog).values({
    at: ctx.at,
    actorType: 'system',
    actor: 'api',
    action: 'privacy.export_requested',
    targetUserId: userId,
    details: { privacyRequestId: row!.id, ...(ctx.requestId ? { requestId: ctx.requestId } : {}) },
  });
  return row!;
}

/** The caller's own export request; 404 for anyone else's (no hint that it exists). */
export async function getOwnExport(db: DbOrTx, userId: string, id: string) {
  const [row] = await db
    .select()
    .from(privacyRequests)
    .where(
      and(
        eq(privacyRequests.id, id),
        eq(privacyRequests.userId, userId),
        eq(privacyRequests.kind, 'export'),
      ),
    )
    .limit(1);
  if (!row) throw errors.notFound();
  return row;
}

/**
 * The contract's `ExportRequest`. A ready file gets a fresh signed link on every read, never
 * stored, and never valid past the file's own expiry. A file past its expiry reads as expired
 * even before the job has deleted it.
 */
export async function toExportDto(
  deps: { clock: Clock; exportStore: ExportStore | null },
  row: PrivacyRequestRow,
) {
  const now = deps.clock.now();
  const expiresAt = row.downloadExpiresAt;
  const secondsLeft = expiresAt ? Math.floor((expiresAt.getTime() - now.getTime()) / 1000) : 0;
  // Under a second counts as past: Cloud Storage refuses a link that lasts 0 seconds.
  const downloadable = row.status === 'ready' && !!row.downloadObject && secondsLeft > 0;
  const status =
    row.status === 'ready' && !downloadable
      ? 'expired'
      : (row.status as 'queued' | 'processing' | 'ready' | 'expired');
  const downloadUrl =
    downloadable && deps.exportStore
      ? await deps.exportStore.signedUrl(row.downloadObject!, {
          at: now,
          expiresInSeconds: Math.min(PRIVACY_POLICY.exportLinkSeconds, secondsLeft),
          downloadName: EXPORT_FILE_NAME,
        })
      : null;
  return {
    id: row.id,
    status,
    requestedAt: row.requestedAt.toISOString(),
    readyBy: row.dueAt.toISOString(),
    downloadUrl,
    downloadExpiresAt: status === 'expired' ? null : (expiresAt?.toISOString() ?? null),
  };
}

/** What building an export needs: the jobs' deps, or admin-api's (A-05 retry). */
export type ExportBuildDeps = Pick<
  JobDeps,
  'db' | 'clock' | 'logger' | 'phoneCipher' | 'exportStore' | 'exportReadyNotice'
>;

export interface ExportRunResult {
  built: number;
  expired: number;
  failed: number;
}

/**
 * The export half of the `privacy-requests` job (retention.md §8): deletes files past their
 * download window (or whose account has been erased), then builds every queued export. Each file
 * and each build is independent; a failure is logged and retried next run.
 */
export async function runExports(deps: JobDeps): Promise<ExportRunResult> {
  const result: ExportRunResult = { built: 0, expired: 0, failed: 0 };
  const now = deps.clock.now();
  const store = deps.exportStore;

  const expiring = await deps.db
    .select({ id: privacyRequests.id, object: privacyRequests.downloadObject })
    .from(privacyRequests)
    .innerJoin(users, eq(users.id, privacyRequests.userId))
    .where(
      and(
        eq(privacyRequests.kind, 'export'),
        eq(privacyRequests.status, 'ready'),
        or(lte(privacyRequests.downloadExpiresAt, now), eq(users.status, 'deleted')),
      ),
    )
    .limit(BATCH);
  const queued = await deps.db
    .select({ id: privacyRequests.id })
    .from(privacyRequests)
    .where(and(eq(privacyRequests.kind, 'export'), eq(privacyRequests.status, 'queued')))
    .orderBy(asc(privacyRequests.requestedAt))
    .limit(BATCH);

  if (!store) {
    if (expiring.length + queued.length > 0) {
      result.failed = expiring.length + queued.length;
      notConfigured(deps.logger, result.failed);
    }
    return result;
  }

  for (const row of expiring) {
    try {
      if (row.object) await store.delete(row.object);
      await deps.db
        .update(privacyRequests)
        .set({ status: 'expired' })
        .where(and(eq(privacyRequests.id, row.id), eq(privacyRequests.status, 'ready')));
      result.expired++;
    } catch (err) {
      result.failed++;
      deps.logger.error(
        { code: 'privacy_export_expiry_failed', privacy_request_id: row.id, ...errorFields(err) },
        'export file deletion failed; retried next run',
      );
    }
  }

  for (const { id } of queued) {
    const outcome = await buildExport(deps, id, now);
    if (outcome !== 'skipped') result[outcome]++;
  }
  return result;
}

/**
 * Builds one queued export by id and sends its ready notice: each due export of the hourly job, and
 * the one an admin retries (A-05). Never throws: a failure is logged and the request stays queued
 * for the next run. `skipped`: no longer queued, being built elsewhere, or the account is erased.
 */
export async function buildExport(
  deps: ExportBuildDeps,
  id: string,
  now = deps.clock.now(),
): Promise<'built' | 'failed' | 'skipped'> {
  const store = deps.exportStore;
  if (!store) {
    notConfigured(deps.logger, 1);
    return 'failed';
  }
  // Two retries of one export in this process (a double click) upload it once.
  if (building.has(id)) return 'skipped';
  building.add(id);
  try {
    const ready = await buildOne(deps, store, id, now);
    if (!ready) return 'skipped';
    deps.logger.info(
      { code: 'privacy_export_ready', user_id: ready.userId, privacy_request_id: id },
      'data export ready',
    );
    try {
      await deps.exportReadyNotice(ready.userId, id);
    } catch (err) {
      deps.logger.error(
        { code: 'privacy_export_notice_failed', privacy_request_id: id, ...errorFields(err) },
        'export-ready notice failed',
      );
    }
    return 'built';
  } catch (err) {
    deps.logger.error(
      { code: 'privacy_export_failed', privacy_request_id: id, ...errorFields(err) },
      'data export failed; retried next run',
    );
    return 'failed';
  } finally {
    building.delete(id);
  }
}

/** The exports this process is building now. */
const building = new Set<string>();

function notConfigured(logger: Logger, waiting: number) {
  logger.error(
    { code: 'exports_not_configured', waiting },
    'data exports are waiting but EXPORTS_BUCKET is not set',
  );
}

/**
 * Builds one export: reads the file's data in one transaction, uploads it holding no database
 * connection (it can take 30 seconds, and admin-api has 2), then marks the row ready in another.
 * The row stays `queued` until then, so a crash or a failed upload leaves it for the next run, which
 * overwrites the same object. If another process built it meanwhile, both files are the user's own
 * data and the first to finish announces it; this one changes nothing.
 */
async function buildOne(deps: ExportBuildDeps, store: ExportStore, id: string, now: Date) {
  const stillQueued = and(eq(privacyRequests.id, id), eq(privacyRequests.status, 'queued'));
  const file = await deps.db.transaction(async (tx) => {
    const [row] = await tx.select().from(privacyRequests).where(stillQueued).limit(1);
    if (!row) return null;
    const [user] = await tx
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, row.userId))
      .limit(1);
    // Erased since it was asked for: nothing of theirs is left to export.
    if (!user || user.status === 'deleted') {
      await tx.update(privacyRequests).set({ status: 'expired' }).where(stillQueued);
      return null;
    }
    return JSON.stringify(await buildExportDocument(tx, deps, row.userId, now), null, 2);
  });
  if (file === null) return null;

  const object = `${id}.json`;
  await store.put(object, file);

  return deps.db.transaction(async (tx) => {
    const days = await configNumber(tx, 'export.download_days', PRIVACY_POLICY.exportDownloadDays);
    const [ready] = await tx
      .update(privacyRequests)
      .set({
        status: 'ready',
        completedAt: now,
        downloadObject: object,
        downloadExpiresAt: new Date(now.getTime() + days * DAY_MS),
      })
      .where(stillQueued)
      .returning();
    if (!ready) return null;
    await tx.insert(auditLog).values({
      at: now,
      actorType: 'system',
      actor: 'privacy-requests',
      action: 'privacy.export_ready',
      targetUserId: ready.userId,
      details: { privacyRequestId: id },
    });
    return ready;
  });
}
