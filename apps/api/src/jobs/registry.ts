/**
 * Scheduled jobs, one Cloud Run job each, run as `node dist/jobs.js <name>`. The names match
 * infra/terraform `scheduled_jobs`. WS6 replaces each placeholder with the real handler.
 */
export type JobHandler = () => Promise<void>;

const placeholder =
  (name: string): JobHandler =>
  async () => {
    console.warn(
      JSON.stringify({ severity: 'WARNING', message: 'job has no handler yet', job: name }),
    );
  };

export const JOB_NAMES = [
  'salary-credit',
  'cycle-close',
  'coins',
  'coin-expiry',
  'bill-reminders',
  'nudges',
  'weekly-checkin',
  'privacy-requests',
] as const;

export type JobName = (typeof JOB_NAMES)[number];

export const jobs: Record<JobName, JobHandler> = Object.fromEntries(
  JOB_NAMES.map((name) => [name, placeholder(name)]),
) as Record<JobName, JobHandler>;

export function isJobName(name: string | undefined): name is JobName {
  return (JOB_NAMES as readonly string[]).includes(name ?? '');
}
