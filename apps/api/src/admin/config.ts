import type { z } from '@hono/zod-openapi';
import { CONFIG_KEY_SPECS, type ConfigKeySpec } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { and, desc, eq, lt, sql } from 'drizzle-orm';
import { isUniqueViolation } from '../core/db';
import { errors } from '../core/errors';
import { liveConfig } from '../modules/config/config-service';
import { writeAudit } from './audit';
import type { AdminDeps } from './deps';
import { adminErrors, type StaffContext } from './http';
import { decodeCursor, pageOf, PG_TIMESTAMP, UUID } from './paging';
import { hasRole } from './roles';
import type { StaffAction } from './users';

const { appConfig, auditLog, staffUsers } = schema;
type Row = typeof appConfig.$inferSelect;
type Value = string | number | boolean;
type Spec = z.infer<typeof ConfigKeySpec>;

/** One key whose value a publish changes. */
export interface ConfigChange {
  key: string;
  section: 'flags' | 'values';
  from: Value;
  to: Value;
}

type Sections = { flags: Record<string, Value>; values: Record<string, Value> };

/** The keys present before and after whose value differs, flags first. */
export function configChanges(before: Sections, after: Sections): ConfigChange[] {
  return (['flags', 'values'] as const).flatMap((section) =>
    Object.keys(after[section])
      .filter((key) => Object.hasOwn(before[section], key))
      .filter((key) => before[section][key] !== after[section][key])
      .map((key) => ({ key, section, from: before[section][key]!, to: after[section][key]! })),
  );
}

/**
 * A-08 (CC-1 F, `ConfigKeySpec`): every changed key must have a spec in its section (400), be
 * editable by the caller's role (403; a locked key has no edit role), and fit the spec's type,
 * range and pattern (400).
 */
export function checkAgainstSpecs(
  specs: readonly Spec[],
  changes: readonly ConfigChange[],
  role: StaffContext['role'],
) {
  for (const c of changes) {
    const spec = specs.find((s) => s.key === c.key && s.section === c.section);
    if (!spec) throw errors.invalidRequest();
    if (spec.locked || spec.editRole === null || !hasRole({ role }, spec.editRole)) {
      throw adminErrors.forbidden();
    }
    const v = c.to;
    const fits =
      spec.type === 'boolean'
        ? typeof v === 'boolean'
        : spec.type === 'integer'
          ? typeof v === 'number' &&
            Number.isInteger(v) &&
            (spec.min === undefined || v >= spec.min) &&
            (spec.max === undefined || v <= spec.max)
          : typeof v === 'string' &&
            // `spec.pattern` is a constant in the contract's key specs, never staff or user input.
            // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
            (spec.pattern === undefined || new RegExp(spec.pattern).test(v));
    if (!fits) throw errors.invalidRequest();
  }
}

export interface ConfigDraft {
  baseVersion: number;
  flags: Record<string, boolean>;
  values: Record<string, Value>;
  minSupportedAppVersion: { android: string; ios: string };
}

/**
 * Keys no one changes from A-08 (PROPOSED, open question 8): consent notice versions follow legal
 * approval (consents §5), and the sync epoch makes every phone resync (offline-sync §13). The SPA
 * locks the same keys (`isLockedKey` in apps/admin).
 */
export const isLockedKey = (key: string) => key.startsWith('consent.') || key === 'sync_epoch';

const APP_VERSION = /^\d+\.\d+\.\d+$/;

function toConfigVersion(row: Row) {
  return {
    version: row.version,
    flags: row.flags,
    values: row.values,
    minSupportedAppVersion: { android: row.minAndroidVersion, ios: row.minIosVersion },
    publishedAt: row.publishedAt.toISOString(),
    publishedBy: row.publishedBy,
  };
}

/** A-08: the live config (the highest version). Migration 0002 guarantees one. */
export async function getConfig(deps: AdminDeps) {
  const row = await liveConfig(deps.db);
  if (!row) throw errors.configUnavailable();
  return toConfigVersion(row);
}

/**
 * The editor changes values, not the set of keys or their types (PROPOSED, open question 10):
 * adding or removing keys waits for a key registry (CC-1 F, `ConfigKeySpec`). A locked key that
 * changes is a 403; any other bad draft, including one that changes nothing, is a 400.
 */
function checkDraft(live: Row, draft: ConfigDraft) {
  const pairs: [Record<string, Value>, Record<string, Value>][] = [
    [live.flags, draft.flags],
    [live.values, draft.values],
  ];
  let changed =
    draft.minSupportedAppVersion.android !== live.minAndroidVersion ||
    draft.minSupportedAppVersion.ios !== live.minIosVersion;
  for (const [before, after] of pairs) {
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (before[key] !== after[key] && isLockedKey(key)) throw adminErrors.forbidden();
    }
  }
  for (const [before, after] of pairs) {
    const keys = Object.keys(before);
    if (keys.length !== Object.keys(after).length) throw errors.invalidRequest();
    for (const key of keys) {
      if (!Object.hasOwn(after, key) || typeof after[key] !== typeof before[key]) {
        throw errors.invalidRequest();
      }
      if (after[key] !== before[key]) changed = true;
    }
  }
  const { android, ios } = draft.minSupportedAppVersion;
  if (!APP_VERSION.test(android) || !APP_VERSION.test(ios) || !changed) {
    throw errors.invalidRequest();
  }
}

/**
 * A-08: publishes the next version against the one the admin opened, with who and why, and one
 * audit row in the same transaction. Two publishes from the same version race on the primary key:
 * the second gets `version_conflict`.
 */
export async function publishConfig(deps: AdminDeps, draft: ConfigDraft, action: StaffAction) {
  try {
    return await deps.db.transaction(async (tx) => {
      const live = await liveConfig(tx);
      if (!live) throw errors.configUnavailable();
      if (live.version !== draft.baseVersion) throw adminErrors.versionConflict();
      checkDraft(live, draft);
      const changes = configChanges(live, draft);
      checkAgainstSpecs(CONFIG_KEY_SPECS, changes, action.staff.role);
      const now = deps.clock.now();
      const [row] = await tx
        .insert(appConfig)
        .values({
          version: live.version + 1,
          flags: draft.flags,
          values: draft.values,
          minAndroidVersion: draft.minSupportedAppVersion.android,
          minIosVersion: draft.minSupportedAppVersion.ios,
          publishedAt: now,
          publishedBy: action.staff.email,
          reason: action.reason,
        })
        .returning();
      if (!row) throw new Error('app_config insert returned nothing');
      await writeAudit(tx, {
        ...action,
        action: 'config.publish',
        at: now,
        details: { version: row.version },
      });
      // One row per changed key: the per-key change history (A-08) reads these.
      for (const c of changes) {
        await writeAudit(tx, {
          ...action,
          action: 'config.key.change',
          at: now,
          details: { key: c.key, from: c.from, to: c.to, version: row.version },
        });
      }
      return toConfigVersion(row);
    });
  } catch (err) {
    if (isUniqueViolation(err, 'app_config_pkey')) throw adminErrors.versionConflict();
    throw err;
  }
}

/** Config versions are positive integers; a cursor holds the last one shown. */
const VERSION = /^[1-9]\d{0,9}$/;

/** A-08 change history: every published version newest first, with who and why. */
export async function listConfigVersions(
  deps: AdminDeps,
  query: { limit: number; cursor?: string | undefined },
) {
  const [before] = query.cursor ? decodeCursor(query.cursor, [VERSION]) : [];
  const rows = await deps.db
    .select({
      version: appConfig.version,
      publishedAt: appConfig.publishedAt,
      publishedBy: appConfig.publishedBy,
      reason: appConfig.reason,
    })
    .from(appConfig)
    .where(before === undefined ? undefined : lt(appConfig.version, Number(before)))
    .orderBy(desc(appConfig.version))
    .limit(query.limit + 1);
  return pageOf(
    rows,
    query.limit,
    (r) => ({ ...r, publishedAt: r.publishedAt.toISOString() }),
    (r) => [String(r.version)],
  );
}

/** A-08: every key's spec (contracts `CONFIG_KEY_SPECS`), for the editor's help text and checks. */
export function configSchema() {
  return { keys: [...CONFIG_KEY_SPECS] };
}

/**
 * A-08 change history of one key, newest first, from its `config.key.change` audit rows: who
 * (the staff member's email), when, old → new, and the publish reason. 404 for a key with no spec.
 */
export async function listConfigKeyHistory(
  deps: AdminDeps,
  key: string,
  query: { limit: number; cursor?: string | undefined },
) {
  if (!CONFIG_KEY_SPECS.some((s) => s.key === key)) throw errors.notFound();
  const where = [
    eq(auditLog.action, 'config.key.change'),
    sql`${auditLog.details}->>'key' = ${key}`,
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
      actor: auditLog.actor,
      reason: auditLog.reason,
      details: auditLog.details,
      email: staffUsers.email,
    })
    .from(auditLog)
    .leftJoin(staffUsers, sql`${staffUsers.id}::text = ${auditLog.actor}`)
    .where(and(...where))
    .orderBy(desc(auditLog.at), desc(auditLog.id))
    .limit(query.limit + 1);
  return pageOf(
    rows,
    query.limit,
    (r) => ({
      version: Number(r.details?.['version']),
      at: r.at.toISOString(),
      by: r.email ?? r.actor,
      from: r.details?.['from'] as Value,
      to: r.details?.['to'] as Value,
      reason: r.reason,
    }),
    (r) => [r.atKey, r.id],
  );
}
