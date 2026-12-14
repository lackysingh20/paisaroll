// Cloud Run jobs entry: `node dist/jobs.js <job-name>`.
import { runJob } from '../jobs/run';

// A job may set a failing exit code itself (privacy-requests does); only a failure overrides it.
const code = await runJob(process.argv[2]);
if (code !== 0) process.exitCode = code;
