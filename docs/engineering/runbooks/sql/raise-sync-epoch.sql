-- Raise sync_epoch by one after a database restore (database-restore.md §5 step 6).
--
-- Every device sees the new epoch on its next pull, resyncs, and re-pushes the entries the restore
-- lost (offline-sync.md §13). The admin console and admin-api refuse to change this key
-- (admin/config.ts isLockedKey), so it is changed here, by hand, after review.
--
-- It publishes a new app_config version: a copy of the live one (flags, values, minimum app
-- versions) with only sync_epoch raised. Earlier versions stay, so the change can be audited and,
-- if needed, followed by another version. Run once per restore:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f raise-sync-epoch.sql
-- Covered by apps/api/test/integration/restore-sync-epoch.test.ts.
BEGIN;

-- No other config publish can slip in between reading the live version and adding the next.
LOCK TABLE app_config IN EXCLUSIVE MODE;

INSERT INTO app_config (version, flags, values, min_android_version, min_ios_version, published_by, reason)
SELECT
  version + 1,
  flags,
  jsonb_set(values, '{sync_epoch}', to_jsonb(coalesce((values ->> 'sync_epoch')::int, 1) + 1)),
  min_android_version,
  min_ios_version,
  'restore-runbook',
  'Database restore: sync_epoch raised so every device resyncs (database-restore.md §5 step 6)'
FROM app_config
ORDER BY version DESC
LIMIT 1;

COMMIT;
