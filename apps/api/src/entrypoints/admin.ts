import { createDb } from '@paisaroll/db';
import { createAdminApp } from '../app';
import { buildAdminDeps } from '../core/deps';
import { readAdminConfig, readDbConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { serveApp } from '../core/serve';

let config;
let dbConfig;
try {
  config = readAdminConfig();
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
// When WS10's src/admin lands, pass its routes as the second argument:
//   createAdminRoutes({ ...deps, iap: createIapVerifier({ audience: config.iapAudience, clock: deps.clock }) })
serveApp('admin-api', createAdminApp(deps));
