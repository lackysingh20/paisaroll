import { createDb } from '@paisaroll/db';
import { createAdminRoutes, createIapVerifier } from '../admin';
import { createAdminApp } from '../app';
import { buildAdminDeps } from '../core/deps';
import { checkProductionSettings, readAdminConfig, readDbConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { serveApp } from '../core/serve';

let config;
let dbConfig;
try {
  config = readAdminConfig();
  checkProductionSettings('admin', config);
  dbConfig = readDbConfig();
} catch (err) {
  // Fail fast with the names of the bad settings only (never their values).
  console.error(JSON.stringify({ severity: 'CRITICAL', message: (err as Error).message }));
  process.exit(1);
}

const logger = createLogger({
  level: config.logLevel,
  service: 'admin-api',
  env: config.appEnv,
  version: config.version,
  gcpProjectId: config.gcpProjectId,
});
const { db } = createDb(dbConfig);
const deps = buildAdminDeps({ config, db, logger });
const iap = createIapVerifier({ audience: config.iapAudience, clock: deps.clock });
serveApp('admin-api', createAdminApp(deps, createAdminRoutes({ ...deps, iap })));
