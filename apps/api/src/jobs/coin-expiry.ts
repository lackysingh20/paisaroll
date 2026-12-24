import { createDb } from '@paisaroll/db';
import { buildJobDeps } from '../core/deps';
import { readDbConfig, readJobsConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { expireCoins } from '../modules/coins';
import { scheduleCoinExpiryPushes } from '../modules/notifications';

/**
 * 02:00 IST (SH §13.1, §13.7): expires what is left of lots whose date has come, then plans N17
 * for coins expiring in 30 days. Idempotent: one expiry row per lot, one push per expiry date.
 */
export async function coinExpiryJob() {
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
    const e = await expireCoins(deps, dbConfig.max);
    const p = await scheduleCoinExpiryPushes(deps, dbConfig.max);
    logger.info(
      {
        code: 'coin_expiry_run',
        users: e.users,
        expired: e.expired,
        failed: e.failed,
        pushes: p.scheduled,
        pushes_failed: p.failed,
      },
      'coin expiry run finished',
    );
    // The others were done; a non-zero exit retries the rest and lets the job's alerting see it.
    if (e.failed || p.failed) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
