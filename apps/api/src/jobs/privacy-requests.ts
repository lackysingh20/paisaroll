import { createDb } from '@paisaroll/db';
import { buildJobDeps } from '../core/deps';
import { readDbConfig, readJobsConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { eraseDueAccounts } from '../modules/privacy/erasure';
import { runExports } from '../modules/privacy/export-service';

/**
 * Hourly (WS4, PROPOSED): erases accounts whose 30-day deletion wait has ended, then builds queued
 * data exports and deletes expired ones (retention.md §7.3, §8). Erasure runs first, so an erased
 * account's export file goes in the same run.
 */
export async function privacyRequestsJob() {
  const config = readJobsConfig();
  const logger = createLogger({
    level: config.logLevel,
    service: 'jobs',
    env: config.appEnv,
    version: config.version,
    gcpProjectId: config.gcpProjectId,
  });
  const { db, pool } = createDb(readDbConfig());
  try {
    const deps = buildJobDeps({ config, db, logger });
    const erasure = await eraseDueAccounts(deps);
    const exports = await runExports(deps);
    logger.info(
      {
        code: 'privacy_requests_run',
        ...erasure,
        exports_built: exports.built,
        exports_expired: exports.expired,
        exports_failed: exports.failed,
      },
      'privacy requests run finished',
    );
    // A failure is retried next hour; a non-zero exit lets the job's alerting see it.
    if (erasure.failed > 0 || exports.failed > 0) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
