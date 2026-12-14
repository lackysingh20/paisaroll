import { createDb } from '@paisaroll/db';
import { buildJobDeps } from '../core/deps';
import { readDbConfig, readJobsConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { eraseDueAccounts } from '../modules/privacy/erasure';

/** Hourly (WS4, PROPOSED): erases accounts whose 30-day deletion wait has ended. */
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
    const result = await eraseDueAccounts(buildJobDeps({ config, db, logger }));
    logger.info({ code: 'privacy_requests_run', ...result }, 'privacy requests run finished');
    // A failed account is retried next hour; a non-zero exit lets the job's alerting see it.
    if (result.failed > 0) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
