/**
 * consents.md §7: withdrawing the `analytics` consent also deletes the member's PostHog person and
 * events, by a job (PROPOSED: within the hour, well inside the 30 days the table allows). The app
 * stops sending at once (`posthog.optOut()`). Uses the E38 eraser that account erasure uses.
 *
 * Each withdrawal is done once: a `analytics.erased` audit row names the consent row it acted on,
 * so a failed call is retried on the next run and a later re-grant and withdrawal is erased again.
 * While PostHog isn't configured nothing is recorded, so the backlog is caught up once it is.
 */
import { schema } from '@paisaroll/db';
import { sql } from 'drizzle-orm';
import { errorFields } from '../../core/logger';
import type { JobDeps } from '../../core/deps';

const { auditLog } = schema;

/** PROPOSED: withdrawals handled per run; the rest wait an hour. */
const BATCH = 200;

export async function eraseWithdrawnAnalytics(
  deps: Pick<JobDeps, 'db' | 'clock' | 'logger' | 'analyticsEraser'>,
): Promise<{ erased: number; failed: number }> {
  const eraser = deps.analyticsEraser;
  if (!eraser) return { erased: 0, failed: 0 };
  // Each member's latest analytics consent row, where it's a withdrawal not yet acted on. Accounts
  // being erased are left to erasure, which calls the same eraser.
  const due = await deps.db.execute<{ consent_id: string; user_id: string }>(sql`
    select c.id as consent_id, c.user_id
    from (
      select distinct on (user_id) id, user_id, status
      from consents
      where type = 'analytics'
      order by user_id, created_at desc, id desc
    ) c
    join users u on u.id = c.user_id and u.status <> 'deleted'
    where c.status = 'withdrawn'
      and not exists (
        select 1 from audit_log a
        where a.action = 'analytics.erased' and a.details ->> 'consentId' = c.id::text
      )
    limit ${BATCH}
  `);
  let erased = 0;
  let failed = 0;
  for (const row of due.rows) {
    try {
      await eraser(row.user_id);
    } catch (err) {
      failed += 1;
      deps.logger.warn(
        { code: 'analytics_erase_failed', user_id: row.user_id, ...errorFields(err) },
        'analytics erase failed; retried next run',
      );
      continue;
    }
    await deps.db.insert(auditLog).values({
      at: deps.clock.now(),
      actorType: 'system',
      actor: 'jobs',
      action: 'analytics.erased',
      targetUserId: row.user_id,
      details: { consentId: row.consent_id },
    });
    erased += 1;
  }
  return { erased, failed };
}
