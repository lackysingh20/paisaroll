import { createWorkerApp } from '../app';
import { systemClock } from '../core/clock';
import { checkProductionSettings, readWorkerConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { serveApp } from '../core/serve';
import { createTaskTokenVerifier } from '../core/tasks-oidc';

let config;
try {
  config = readWorkerConfig();
  checkProductionSettings('worker', config);
} catch (err) {
  // Fail fast with the names of the bad settings only (never their values).
  console.error(JSON.stringify({ severity: 'CRITICAL', message: (err as Error).message }));
  process.exit(1);
}

const logger = createLogger({
  level: config.logLevel,
  service: 'worker',
  env: config.appEnv,
  version: config.version,
  gcpProjectId: config.gcpProjectId,
});
const verifyTask = createTaskTokenVerifier({
  audience: config.tasks.workerUrl,
  email: config.tasks.invokerServiceAccount,
  clock: systemClock,
});
serveApp('worker', createWorkerApp({ logger, verifyTask }));
