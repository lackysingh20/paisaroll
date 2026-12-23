import { createDb } from '@paisaroll/db';
import { createApp } from '../app';
import { buildDeps } from '../core/deps';
import { checkProductionSettings, readApiConfig, readDbConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { serveApp } from '../core/serve';

let config;
let dbConfig;
try {
  config = readApiConfig();
  checkProductionSettings('api', config);
  dbConfig = readDbConfig();
} catch (err) {
  // Fail fast with the names of the bad settings only (never their values).
  console.error(JSON.stringify({ severity: 'CRITICAL', message: (err as Error).message }));
  process.exit(1);
}

const logger = createLogger({
  level: config.logLevel,
  service: 'api',
  env: config.appEnv,
  version: config.version,
  gcpProjectId: config.gcpProjectId,
});
const { db } = createDb(dbConfig);
serveApp('api', createApp(buildDeps({ config, db, logger })));
