import { createDb } from '@paisaroll/db';
import { buildJobDeps } from '../core/deps';
import { readDbConfig, readJobsConfig } from '../core/env';
import { createLogger } from '../core/logger';
import { eraseWithdrawnAnalytics } from '../modules/privacy/analytics-withdrawal';
import { eraseDueAccounts } from '../modules/privacy/erasure';
import { runExports } from '../modules/privacy/export-service';
import {
  purgeExpired,
  purgeFraudMarkers,
  purgeKeptRecords,
  purgeLeftStaff,
} from '../modules/privacy/purge';

/**
 * Hourly (WS4, PROPOSED): erases accounts whose 30-day deletion wait has ended, then builds queued
 * data exports and deletes expired ones (retention.md §7.3, §8). Erasure runs first, so an erased
 * account's export file goes in the same run. Last, it purges expired OTP requests, sessions,
 * lockouts and rate-limit windows (retention.md §3.1), so no new scheduled job is needed. It also
 * deletes the PostHog data of members who withdrew the analytics consent (consents.md §7).
 */
export async function privacyRequestsJob() {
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
    const erasure = await eraseDueAccounts(deps);
    const exports = await runExports(deps);
    const analytics = await eraseWithdrawnAnalytics(deps);
    const purged = await purgeExpired(deps);
    const kept = await purgeKeptRecords(deps);
    const staff = await purgeLeftStaff(deps);
    const markers = await purgeFraudMarkers(deps);
    logger.info(
      {
        code: 'privacy_requests_run',
        ...erasure,
        exports_built: exports.built,
        exports_expired: exports.expired,
        exports_failed: exports.failed,
        analytics_erased: analytics.erased,
        analytics_failed: analytics.failed,
        purged_otp_requests: purged.otpRequests,
        purged_sessions: purged.sessions,
        purged_otp_lockouts: purged.otpLockouts,
        purged_rate_limits: purged.rateLimits,
        purged_devices: kept.devices,
        purged_webhook_events: kept.webhookEvents,
        purged_privacy_requests: kept.privacyRequests,
        purged_audit_rows: kept.auditLog,
        purged_consents: kept.consents,
        purged_staff: staff,
        purged_fraud_markers: markers,
      },
      'privacy requests run finished',
    );
    // A failure is retried next hour; a non-zero exit lets the job's alerting see it.
    if (erasure.failed > 0 || exports.failed > 0 || analytics.failed > 0) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
