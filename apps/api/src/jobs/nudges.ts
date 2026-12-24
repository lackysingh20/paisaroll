import { createDb } from '@paisaroll/db';
import { buildJobDeps } from '../core/deps';
import { readDbConfig, readJobsConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { scheduleDailyNudges } from '../modules/notifications';

/**
 * Every 15 minutes (notifications §2.3): plans N12 for users whose reminder time is this slot and
 * who haven't logged today; the 5-minute dispatcher sends it. Idempotent: one per user and day.
 */
export async function nudgesJob() {
  const config = readJobsConfig();
  const logger = createLogger({
    level: config.logLevel,
    service: 'jobs',
    env: config.appEnv,
    version: config.version,
    gcpProjectId: config.gcpProjectId,
  });
  const dbConfig = readDbConfig();
  const { db, pool } = createDb(dbConfig);
  try {
    const deps = buildJobDeps({ config, db, logger });
    const s = await scheduleDailyNudges(deps, dbConfig.max);
    logger.info(
      { code: 'nudges_run', slot: s.slot, scheduled: s.scheduled, failed: s.failed },
      'nudges planned',
    );
    // The others were done; a non-zero exit retries the rest and lets the job's alerting see it.
    if (s.failed) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
