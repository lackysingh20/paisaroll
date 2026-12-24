import { schema } from '@paisaroll/db';
import { and, asc, desc, eq, gt, lt, sql } from 'drizzle-orm';
import { isUniqueViolation, type Tx } from '../core/db';
import { errors } from '../core/errors';
import { writeAudit } from './audit';
import type { AdminDeps } from './deps';
import { adminErrors, type StaffContext } from './http';
import { decodeCursor, pageOf } from './paging';
import type { StaffAction } from './users';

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
 * A-09: saves the next version of one key in one language as a draft (support or admin, PRD
 * §13.1), against the version opened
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

const VERSION = /^\d{1,9}$/;

/** Consent notice texts follow legal approval (consents §5), never this editor. */
function refuseConsentNotice(key: string) {
  if (key.startsWith('consent.')) throw adminErrors.forbidden();
}

/**
 * The newest version of one key and language, locked, so publishes and roll backs of the same item
 * take turns. 404 when the item has no version in that language. 409 when a newer version was made
 * while this one waited for its turn: the lock gives back the row it waited for, not the newest.
 */
async function lockLatest(tx: Tx, key: string, locale: Locale) {
  const [latest] = await tx
    .select()
    .from(content)
    .where(and(eq(content.key, key), eq(content.locale, locale)))
    .orderBy(desc(content.version))
    .limit(1)
    .for('update');
  if (!latest) throw errors.notFound();
  const [newer] = await tx
    .select({ version: content.version })
    .from(content)
    .where(
      and(eq(content.key, key), eq(content.locale, locale), gt(content.version, latest.version)),
    )
    .limit(1);
  if (newer) throw adminErrors.versionConflict();
  return latest;
}

async function versionOf(tx: Tx, key: string, locale: Locale, version: number) {
  const [row] = await tx
    .select()
    .from(content)
    .where(and(eq(content.key, key), eq(content.locale, locale), eq(content.version, version)))
    .limit(1);
  if (!row) throw errors.notFound();
  return row;
}

/** The live version stops being live: it is retired, never deleted. */
async function retireLive(tx: Tx, key: string, locale: Locale) {
  const [live] = await tx
    .update(content)
    .set({ status: 'retired' })
    .where(and(eq(content.key, key), eq(content.locale, locale), eq(content.status, 'published')))
    .returning();
  return live;
}

/**
 * A-09 publish (admin, PRD §13.9): the latest version must be a draft (409 otherwise); it goes
 * live and the version it replaces is retired. A disclaimer (`legal`) needs the day counsel signed
 * it off, and only a disclaimer takes one (copy-style §7 rule 3). One audit row.
 */
export async function publishContent(
  deps: AdminDeps,
  key: string,
  input: { locale: Locale; version: number; legalSignoffOn?: string | undefined },
  action: StaffAction,
) {
  refuseConsentNotice(key);
  return deps.db.transaction(async (tx) => {
    const latest = await lockLatest(tx, key, input.locale);
    const target = await versionOf(tx, key, input.locale, input.version);
    if (target.version !== latest.version || target.status !== 'draft') {
      throw adminErrors.versionConflict();
    }
    if ((target.kind === 'legal') !== (input.legalSignoffOn !== undefined)) {
      throw errors.invalidRequest();
    }
    const now = deps.clock.now();
    await retireLive(tx, key, input.locale);
    const [row] = await tx
      .update(content)
      .set({
        status: 'published',
        publishedAt: now,
        publishedBy: action.staff.email,
        legalSignoffOn: input.legalSignoffOn ?? null,
      })
      .where(
        and(
          eq(content.key, key),
          eq(content.locale, input.locale),
          eq(content.version, target.version),
        ),
      )
      .returning();
    await writeAudit(tx, {
      ...action,
      action: 'content.publish',
      at: now,
      details: { key, locale: input.locale, version: target.version },
    });
    return toContentItem(row!);
  });
}

/**
 * A-09 roll back (admin): republishes an older version as a new version, with its legal sign-off
 * day, and retires the live one. PROPOSED (WS-10 open question 11): only a version that was live
 * before (`retired`) can be rolled back to; a draft that never went live, the live version itself,
 * or one with the live version's text, is 409. One audit row.
 */
export async function rollbackContent(
  deps: AdminDeps,
  key: string,
  input: { locale: Locale; toVersion: number },
  action: StaffAction,
) {
  refuseConsentNotice(key);
  try {
    return await deps.db.transaction(async (tx) => {
      const latest = await lockLatest(tx, key, input.locale);
      const target = await versionOf(tx, key, input.locale, input.toVersion);
      if (target.status !== 'retired') throw adminErrors.versionConflict();
      const now = deps.clock.now();
      const live = await retireLive(tx, key, input.locale);
      // Its text is live already: a request sent again, whose first try got through.
      if (live && live.body === target.body && live.kind === target.kind) {
        throw adminErrors.versionConflict();
      }
      const [row] = await tx
        .insert(content)
        .values({
          key,
          locale: input.locale,
          version: latest.version + 1,
          kind: target.kind,
          body: target.body,
          status: 'published',
          updatedAt: now,
          updatedBy: action.staff.email,
          publishedAt: now,
          publishedBy: action.staff.email,
          legalSignoffOn: target.legalSignoffOn,
        })
        .returning();
      await writeAudit(tx, {
        ...action,
        action: 'content.rollback',
        at: now,
        details: { key, locale: input.locale, version: row!.version, fromVersion: target.version },
      });
      return toContentItem(row!);
    });
  } catch (err) {
    if (isUniqueViolation(err, 'content_key_locale_version_pk')) {
      throw adminErrors.versionConflict();
    }
    throw err;
  }
}

/** A-09 history: every version of one key in one language, newest first. 404 when there is none. */
export async function listContentVersions(
  deps: AdminDeps,
  key: string,
  query: { locale: Locale; limit: number; cursor?: string },
) {
  const before = query.cursor ? Number(decodeCursor(query.cursor, [VERSION])[0]) : null;
  const rows = await deps.db
    .select()
    .from(content)
    .where(
      and(
        eq(content.key, key),
        eq(content.locale, query.locale),
        before === null ? undefined : lt(content.version, before),
      ),
    )
    .orderBy(desc(content.version))
    .limit(query.limit + 1);
  if (rows.length === 0 && before === null) throw errors.notFound();
  return pageOf(rows, query.limit, toContentItem, (r) => [String(r.version)]);
}
