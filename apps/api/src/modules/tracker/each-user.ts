import type { Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { errorFields } from '../../core/logger';
import { lockUser } from './lock';

/**
 * A scheduled job's pass over its users: one transaction each, holding that user's lock. A failure
 * rolls back and is logged (codes only) for that user alone; the others go on, because most jobs
 * take only the users due today and would never come back for the rest. `count` hears each result
 * once it is committed. Returns `{ failed }` when any failed, to spread into the job's counts.
 */
export async function eachUser<T>(
  deps: Pick<AppDeps, 'db' | 'logger'>,
  job: string,
  userIds: readonly string[],
  work: (tx: Tx, userId: string) => Promise<T>,
  count?: (result: T) => void,
): Promise<{ failed?: number }> {
  let failed = 0;
  for (const userId of userIds) {
    try {
      const result = await deps.db.transaction(async (tx) => {
        await lockUser(tx, userId);
        return work(tx, userId);
      });
      count?.(result);
    } catch (err) {
      failed += 1;
      deps.logger.error(
        { code: 'job_user_failed', job, user_id: userId, ...errorFields(err) },
        'job failed for one user; the others go on',
      );
    }
  }
  return failed ? { failed } : {};
}
