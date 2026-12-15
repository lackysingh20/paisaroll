/**
 * Scheduled jobs, one Cloud Run job each, run as `node dist/jobs.js <name>`. The names match
 * infra/terraform `scheduled_jobs`. `nudges` runs every 15 minutes for the users' reminder slots and
 * `notifications-dispatch` every 5 minutes (docs/product/notifications.md §4). WS6 replaces each
 * placeholder with the real handler; WS2 owns `privacy-requests`.
 */
import { billRemindersJob } from './bill-reminders';
import { coinExpiryJob } from './coin-expiry';
import { coinsJob } from './coins';
import { cycleCloseJob } from './cycle-close';
import { notificationsDispatchJob } from './notifications-dispatch';
import { nudgesJob } from './nudges';
import { privacyRequestsJob } from './privacy-requests';
import { salaryCreditJob } from './salary-credit';
import { weeklyCheckinJob } from './weekly-checkin';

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
  'notifications-dispatch',
  'weekly-checkin',
  'privacy-requests',
] as const;

export type JobName = (typeof JOB_NAMES)[number];

export const jobs: Record<JobName, JobHandler> = {
  ...(Object.fromEntries(JOB_NAMES.map((name) => [name, placeholder(name)])) as Record<
    JobName,
    JobHandler
  >),
  'salary-credit': salaryCreditJob,
  'cycle-close': cycleCloseJob,
  coins: coinsJob,
  'coin-expiry': coinExpiryJob,
  'bill-reminders': billRemindersJob,
  nudges: nudgesJob,
  'notifications-dispatch': notificationsDispatchJob,
  'weekly-checkin': weeklyCheckinJob,
  'privacy-requests': privacyRequestsJob,
};

export function isJobName(name: string | undefined): name is JobName {
  return (JOB_NAMES as readonly string[]).includes(name ?? '');
}
