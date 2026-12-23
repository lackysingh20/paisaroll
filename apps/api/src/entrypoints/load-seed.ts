// One-off load-test seed (testing.md §2.5; load/README.md):
//   node dist/load-seed.js <count> <file path | gs://bucket/name>   signed-in users and their tokens
//   node dist/load-seed.js history <users> <seed> [salary day]       months of data, empty database
// Uses the api's config and secrets; refused when APP_ENV is prod. Never prints a token.
import { createDb } from '@paisaroll/db';
import { buildDeps } from '../core/deps';
import { readApiConfig, readDbConfig } from '../core/env';
import { createLogger, errorFields } from '../core/logger';
import { seedHistory } from '../modules/loadtest/history';
import { seedLoadUsers, writeSeed } from '../modules/loadtest/seed';

const [countArg, target, seedArg, salaryDayArg] = process.argv.slice(2);
const history = countArg === 'history';
let config;
let dbConfig;
try {
  config = readApiConfig();
  dbConfig = readDbConfig();
  if (!countArg || !target || (history && !seedArg)) {
    throw new Error(
      'Usage: load-seed.js <count> <file | gs://bucket/name>, or history <users> <seed> [salary day]',
    );
  }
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
  const deps = buildDeps({ config, db, logger });
  if (history) {
    await seedHistory(deps, {
      users: Number(target),
      seed: Number(seedArg),
      ...(salaryDayArg ? { salaryDay: Number(salaryDayArg) } : {}),
    });
  } else {
    await writeSeed(target, await seedLoadUsers(deps, Number(countArg)));
  }
} catch (err) {
  logger.error({ code: 'load_seed_failed', ...errorFields(err) }, 'load seed failed');
  process.exitCode = 1;
} finally {
  await pool.end();
}
