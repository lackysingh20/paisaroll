// One-off load-test seed (testing.md §2.5; load/README.md):
//   node dist/load-seed.js <count> <file path | gs://bucket/name>
// Uses the api's config and secrets; refused when APP_ENV is prod. Never prints a token.
import { createDb } from '@paisaroll/db';
import { buildDeps } from '../core/deps';
import { readApiConfig, readDbConfig } from '../core/env';
import { createLogger, errorFields } from '../core/logger';
import { seedLoadUsers, writeSeed } from '../modules/loadtest/seed';

const [countArg, target] = process.argv.slice(2);
let config;
let dbConfig;
try {
  config = readApiConfig();
  dbConfig = readDbConfig();
  if (!countArg || !target)
    throw new Error('Usage: load-seed.js <count> <file | gs://bucket/name>');
} catch (err) {
  console.error(JSON.stringify({ severity: 'CRITICAL', message: (err as Error).message }));
  process.exit(1);
}

const logger = createLogger({
  level: config.logLevel,
  service: 'load-seed',
  env: config.appEnv,
  version: config.version,
  gcpProjectId: config.gcpProjectId,
});
const { db, pool } = createDb(dbConfig);
try {
  const users = await seedLoadUsers(buildDeps({ config, db, logger }), Number(countArg));
  await writeSeed(target, users);
} catch (err) {
  logger.error({ code: 'load_seed_failed', ...errorFields(err) }, 'load seed failed');
  process.exitCode = 1;
} finally {
  await pool.end();
}
