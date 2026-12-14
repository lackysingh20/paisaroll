import { schema } from '@paisaroll/db';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { isUniqueViolation } from '../core/db';
import { errors } from '../core/errors';
import { writeAudit } from './audit';
import type { AdminDeps } from './deps';
import { adminErrors, type StaffContext } from './http';
import { decodeCursor, pageOf } from './paging';

const { content } = schema;
type Row = typeof content.$inferSelect;
type Kind = (typeof schema.contentKind.enumValues)[number];
type Locale = (typeof schema.contentLocale.enumValues)[number];

const KEY = /^[a-z0-9_.-]+$/;
const LOCALE = /^(en|hi)$/;

/**
 * A-09: the latest version of each key and language, in key order. A kind filter applies to that
 * latest version, so an item whose kind changed is listed under its current kind only.
 */
export async function listContent(
  deps: AdminDeps,
  query: { limit: number; cursor?: string; kind?: Kind },
) {
  const after = query.cursor ? decodeCursor(query.cursor, [KEY, LOCALE]) : null;
  const latest = deps.db
    .selectDistinctOn([content.key, content.locale])
    .from(content)
    .where(
      after
        ? sql`(${content.key}, ${content.locale}) > (${after[0]}, ${after[1]}::content_locale)`
        : undefined,
    )
    .orderBy(asc(content.key), asc(content.locale), desc(content.version))
    .as('latest');
  const rows = await deps.db
    .select()
    .from(latest)
    .where(query.kind ? eq(latest.kind, query.kind) : undefined)
    .orderBy(asc(latest.key), asc(latest.locale))
    .limit(query.limit + 1);
  return pageOf(rows, query.limit, toContentItem, (r) => [r.key, r.locale]);
}

function toContentItem(r: Row) {
  return {
    key: r.key,
    locale: r.locale,
    kind: r.kind,
    body: r.body,
    version: r.version,
    status: r.status,
    updatedAt: r.updatedAt.toISOString(),
    updatedBy: r.updatedBy,
    publishedAt: r.publishedAt?.toISOString() ?? null,
    publishedBy: r.publishedBy,
    legalSignoffOn: r.legalSignoffOn,
  };
}

/**
 * A-09: saves the next version of one key in one language, against the version the admin opened
 * (`null` for a new item), with one audit row in the same transaction. Two saves from the same
 * version race on the primary key: the second gets `version_conflict`. A key keeps its kind.
 * Consent notice texts (`consent.<type>`) are refused for every role: they change only after legal
 * approval (consents §5; PRD §13.9).
 */
export async function saveContent(
  deps: AdminDeps,
  key: string,
  draft: { locale: Locale; kind: Kind; body: string; baseVersion: number | null },
  action: { staff: StaffContext; requestId: string },
) {
  if (key.startsWith('consent.')) throw adminErrors.forbidden();
  try {
    return await deps.db.transaction(async (tx) => {
      const [latest] = await tx
        .select({ version: content.version, kind: content.kind })
        .from(content)
        .where(and(eq(content.key, key), eq(content.locale, draft.locale)))
        .orderBy(desc(content.version))
        .limit(1);
      if ((latest?.version ?? null) !== draft.baseVersion) throw adminErrors.versionConflict();
      if (latest && latest.kind !== draft.kind) throw errors.invalidRequest();
      const now = deps.clock.now();
      const [row] = await tx
        .insert(content)
        .values({
          key,
          locale: draft.locale,
          version: (latest?.version ?? 0) + 1,
          kind: draft.kind,
          body: draft.body,
          updatedAt: now,
          updatedBy: action.staff.email,
        })
        .returning();
      if (!row) throw new Error('content insert returned nothing');
      await writeAudit(tx, {
        ...action,
        action: 'content.save',
        at: now,
        details: { key, locale: row.locale, version: row.version },
      });
      return toContentItem(row);
    });
  } catch (err) {
    if (isUniqueViolation(err, 'content_key_locale_version_pk')) {
      throw adminErrors.versionConflict();
    }
    throw err;
  }
}
