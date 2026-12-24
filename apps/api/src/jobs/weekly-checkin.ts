import { createDb } from '@paisaroll/db';
import { buildJobDeps } from '../core/deps';
import { readDbConfig, readJobsConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { generateCheckins } from '../modules/checkins';
import { scheduleCheckinPushes } from '../modules/notifications';

/**
 * Sunday 7 pm IST (PROPOSED, Q3): this week's check-in for every tracker user who has had their
 * first (PRD §9.6 rule 1). Idempotent: one per user and week ending.
 */
export async function weeklyCheckinJob() {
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
    const s = await generateCheckins(deps, dbConfig.max);
    const p = await scheduleCheckinPushes(deps, dbConfig.max);
    logger.info(
      {
        code: 'weekly_checkin_run',
        created: s.created,
        failed: s.failed,
        skipped: s.skipped,
        pushes: p.scheduled,
        pushes_failed: p.failed,
      },
      'weekly check-in run finished',
    );
    // The others were done; a non-zero exit retries the rest and lets the job's alerting see it.
    if (s.failed || p.failed) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
