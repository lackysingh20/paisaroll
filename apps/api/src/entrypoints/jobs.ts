// Cloud Run jobs entry: `node dist/jobs.js <job-name>`.
import { isJobName, JOB_NAMES, jobs } from '../jobs/registry';

const name = process.argv[2];
if (!isJobName(name)) {
  console.error(
    JSON.stringify({ severity: 'ERROR', message: 'unknown job', job: name, known: JOB_NAMES }),
  );
  process.exit(2);
}
await jobs[name]();
