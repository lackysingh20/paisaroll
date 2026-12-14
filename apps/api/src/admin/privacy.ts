import { schema } from '@paisaroll/db';
import { and, asc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { errors } from '../core/errors';
import type { AdminDeps } from './deps';
import { decodeCursor, pageOf, PG_TIMESTAMP, UUID } from './paging';

const { privacyRequests } = schema;
type Status = (typeof schema.privacyRequestStatus.enumValues)[number];

/**
 * Requests whose clock is still running: an export not yet ready (72 hours) or a deletion not yet
 * run (30 days). PROPOSED default for A-05 (WS-10 status, open question 9); any single status
 * can still be asked for.
 */
export const OPEN_STATUSES: readonly Status[] = ['queued', 'processing', 'scheduled'];

const isStatus = (s: string): s is Status =>
  (schema.privacyRequestStatus.enumValues as readonly string[]).includes(s);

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
  return pageOf(
    rows,
    query.limit,
    (r) => ({
      id: r.id,
      userId: r.userId,
      kind: r.kind,
      status: r.status,
      requestedAt: r.requestedAt.toISOString(),
      dueBy: r.dueAt.toISOString(),
      completedAt: r.completedAt?.toISOString() ?? null,
      downloadExpiresAt: r.downloadExpiresAt?.toISOString() ?? null,
    }),
    (r) => [r.dueKey, r.id],
  );
}
