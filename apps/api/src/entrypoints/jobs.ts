// Cloud Run jobs entry: `node dist/jobs.js <job-name>`.
import { checkProductionSettings, readJobsConfig } from '../core/env';
import { runJob } from '../jobs/run';

try {
  checkProductionSettings('jobs', readJobsConfig());
} catch (err) {
  // Fail fast with the names of the bad settings only (never their values).
  console.error(JSON.stringify({ severity: 'CRITICAL', message: (err as Error).message }));
  process.exit(1);
}

// A job may set a failing exit code itself (privacy-requests does); only a failure overrides it.
const code = await runJob(process.argv[2]);
if (code !== 0) process.exitCode = code;
