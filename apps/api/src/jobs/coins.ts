import { createDb } from '@paisaroll/db';
import { buildJobDeps } from '../core/deps';
import { readDbConfig, readJobsConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { closeAllStreaks } from '../modules/streaks';

/**
 * 01:00 IST (notifications §4; brief item 9): closes yesterday, and the 3 days before it again, for
 * every tracker user: streaks, freezes used automatically, and the weekly streak coins.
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
  const { db, pool } = createDb(readDbConfig());
  try {
    const deps = buildJobDeps({ config, db, logger });
    const s = await closeAllStreaks(deps);
    logger.info({ code: 'coins_run', users: s.users }, 'coins run finished');
  } finally {
    await pool.end();
  }
}
