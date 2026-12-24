import { createDb } from '@paisaroll/db';
import { buildJobDeps } from '../core/deps';
import { readDbConfig, readJobsConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { createPushSender, dispatchDue } from '../modules/notifications';

/**
 * How many users' pushes are under way at once. PROPOSED: most of a push's time is Expo answering,
 * which holds no database connection. Expo takes 600 a second for a project, which this stays under
 * while an answer takes over 0.1 s.
 */
const AT_ONCE = 50;

/**
 * Every 5 minutes (CL 60; the schedule is Terraform's): sends due notifications through the
 * dispatcher (notifications.md §4). Idempotent: a sent, skipped or held message is no longer due.
 * Users waiting for deletion get only N05 (retention.md §7.2 step 5).
 */
export async function notificationsDispatchJob() {
  const config = readJobsConfig();
  const logger = createLogger({
    level: config.logLevel,
    service: 'jobs',
    env: config.appEnv,
    version: config.version,
    gcpProjectId: config.gcpProjectId,
  });
  const { db, pool } = createDb(readDbConfig());
  try {
    const deps = buildJobDeps({ config, db, logger });
    // The same test or live choice as SMS (EXTERNAL_PROVIDERS; test refused in staging and prod).
    const push = createPushSender({
      appEnv: config.appEnv,
      providers: config.sms.providers,
      accessToken: config.expoAccessToken,
    });
    const s = await dispatchDue({ ...deps, push }, AT_ONCE);
    logger.info(
      {
        code: 'notifications_dispatch_run',
        sent: s.sent,
        skipped: s.skipped,
        waiting: s.waiting,
        deferred: s.deferred,
        failed: s.failed,
        provider_errors: s.providerErrors,
        users_failed: s.usersFailed,
      },
      'notifications dispatch run finished',
    );
    // Dead tokens and switched-off users are normal; a push or SMS service failing is not,
    // nor is a user left out: the next run takes them again.
    if (s.providerErrors > 0 || s.usersFailed) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
