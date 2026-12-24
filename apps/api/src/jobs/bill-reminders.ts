import { createDb } from '@paisaroll/db';
import { buildJobDeps } from '../core/deps';
import { readDbConfig, readJobsConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { scheduleBillReminders } from '../modules/notifications';

/**
 * 10:00 IST (notifications §2.2): plans N08 for bills due today and N07 for bills due in 2 days;
 * the 5-minute dispatcher sends them. Idempotent: one per bill and due date.
 */
export async function billRemindersJob() {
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
    const s = await scheduleBillReminders(deps, dbConfig.max);
    logger.info(
      { code: 'bill_reminders_run', scheduled: s.scheduled, failed: s.failed },
      'bill reminders planned',
    );
    // The others were done; a non-zero exit retries the rest and lets the job's alerting see it.
    if (s.failed) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
