import { createDb } from '@paisaroll/db';
import { buildJobDeps } from '../core/deps';
import { readDbConfig, readJobsConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { creditSalaries } from '../modules/cycle-close';

/**
 * 00:05 IST (architecture §4.4): users whose salary date is today get a `salary` entry, or the
 * balance is marked outdated when nothing was logged in the 5 days before (engine-spec §11.3).
 * Idempotent: the entry id is derived from the user and the date.
 */
export async function salaryCreditJob() {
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
    const s = await creditSalaries(deps, dbConfig.max);
    logger.info(
      {
        code: 'salary_credit_run',
        credited: s.credited,
        skipped: s.skipped,
        not_due: s.notDue,
        failed: s.failed,
      },
      'salary credit run finished',
    );
    // The others were done; a non-zero exit retries the rest and lets the job's alerting see it.
    if (s.failed) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
