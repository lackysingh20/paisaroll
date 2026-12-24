import { createDb } from '@paisaroll/db';
import { buildJobDeps } from '../core/deps';
import { readDbConfig, readJobsConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { closeCycles } from '../modules/cycle-close';
import { scheduleSalaryDayPushes } from '../modules/notifications';

/**
 * 00:10 IST (architecture §4.4): closes the cycle that ended yesterday for each user whose salary
 * date is today. Each user's salary step runs first in the same transaction, so a late 00:05 run
 * can't leave a cycle closed before its salary. Idempotent: one summary per user and cycle.
 * A cycle that a missed run left open is closed too. As many users go at once as the job has
 * database connections (`DB_POOL_MAX`).
 */
export async function cycleCloseJob() {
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
    const s = await closeCycles(deps, dbConfig.max);
    const p = await scheduleSalaryDayPushes(deps, dbConfig.max);
    logger.info(
      {
        code: 'cycle_close_run',
        closed: s.closed,
        failed: s.failed,
        already_closed: s.alreadyClosed,
        not_tracked: s.notTracked,
        caught_up: s.caughtUp ?? 0,
        pushes: p.scheduled,
        pushes_failed: p.failed,
      },
      'cycle close run finished',
    );
    // The others were done; a non-zero exit retries the rest and lets the job's alerting see it.
    if (s.failed || p.failed) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
