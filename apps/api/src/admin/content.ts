import { schema } from '@paisaroll/db';
import { asc, desc, eq, sql } from 'drizzle-orm';
import type { AdminDeps } from './deps';
import { decodeCursor, pageOf } from './paging';

const { content } = schema;
type Kind = (typeof schema.contentKind.enumValues)[number];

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
  return pageOf(
    rows,
    query.limit,
    (r) => ({
      key: r.key,
      locale: r.locale,
      kind: r.kind,
      body: r.body,
      version: r.version,
      updatedAt: r.updatedAt.toISOString(),
      updatedBy: r.updatedBy,
    }),
    (r) => [r.key, r.locale],
  );
}
