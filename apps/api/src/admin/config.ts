import { schema } from '@paisaroll/db';
import { isUniqueViolation } from '../core/db';
import { errors } from '../core/errors';
import { liveConfig } from '../modules/config/config-service';
import { writeAudit } from './audit';
import type { AdminDeps } from './deps';
import { adminErrors } from './http';
import type { StaffAction } from './users';

const { appConfig } = schema;
type Row = typeof appConfig.$inferSelect;
type Value = string | number | boolean;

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
      return toConfigVersion(row);
    });
  } catch (err) {
    if (isUniqueViolation(err, 'app_config_pkey')) throw adminErrors.versionConflict();
    throw err;
  }
}
