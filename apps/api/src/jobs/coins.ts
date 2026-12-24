import { createDb } from '@paisaroll/db';
import { buildJobDeps } from '../core/deps';
import { readDbConfig, readJobsConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { scheduleFreezePushes, scheduleMoneyTypePushes } from '../modules/notifications';
import { closeAllStreaks } from '../modules/streaks';

/**
 * 01:00 IST (notifications §4; brief item 9): closes yesterday, and the 3 days before it again, for
 * every tracker user: streaks, freezes used automatically, and the weekly streak coins. Then plans
 * N13 (a freeze was used for yesterday) and N16 (the money type is ready for the first time).
 * As many users go at once as the job has database connections (`DB_POOL_MAX`).
 */
export async function coinsJob() {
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
    const s = await closeAllStreaks(deps, dbConfig.max);
    const freeze = await scheduleFreezePushes(deps, dbConfig.max);
    const moneyType = await scheduleMoneyTypePushes(deps, dbConfig.max);
    logger.info(
      {
        code: 'coins_run',
        users: s.users,
        failed: s.failed,
        freeze_pushes: freeze.scheduled,
        money_type_pushes: moneyType.scheduled,
        pushes_failed: (freeze.failed ?? 0) + (moneyType.failed ?? 0) || undefined,
      },
      'coins run finished',
    );
    // The others were done; a non-zero exit retries the rest and lets the job's alerting see it.
    if (s.failed || freeze.failed || moneyType.failed) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
