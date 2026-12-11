import { errorFields } from '../core/logger';
import { isJobName, JOB_NAMES, jobs, type JobHandler, type JobName } from './registry';

/**
 * Runs one job and returns its exit code: 0 done, 1 failed, 2 unknown name. A thrown error is
 * logged with `errorFields` only. Left uncaught, Node would print its message and cause, where
 * Drizzle puts every query value and Postgres its `detail`.
 */
export async function runJob(
  name: string | undefined,
  handlers: Record<JobName, JobHandler> = jobs,
  write: (line: string) => void = (line) => console.error(line),
): Promise<number> {
  if (!isJobName(name)) {
    write(
      JSON.stringify({ severity: 'ERROR', message: 'unknown job', job: name, known: JOB_NAMES }),
    );
    return 2;
  }
  try {
    await handlers[name]();
    return 0;
  } catch (err) {
    write(
      JSON.stringify({
        severity: 'ERROR',
        message: 'job failed',
        code: 'job_failed',
        job: name,
        ...errorFields(err),
      }),
    );
    return 1;
  }
}
