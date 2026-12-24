import type { Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { errorFields, type Logger } from '../../core/logger';
import { lockUser } from './lock';

/**
 * A scheduled job's pass over its users: one transaction each, holding that user's lock. A failure
 * rolls back and is logged (codes only) for that user alone; the others go on, because most jobs
 * take only the users due today and would never come back for the rest. `count` hears each result
 * once it is committed. Returns `{ failed }` when any failed, to spread into the job's counts.
 * `atOnce` users go in parallel, each on its own connection: no more than the pool has. Safe for
 * work that writes only its own user's rows, under that user's lock.
 */
export async function eachUser<T>(
  deps: Pick<AppDeps, 'db' | 'logger'>,
  job: string,
  userIds: readonly string[],
  work: (tx: Tx, userId: string) => Promise<T>,
  count?: (result: T) => void,
  atOnce = 1,
): Promise<{ failed?: number }> {
  let failed = 0;
  const left = userIds.values();
  const takeNext = async () => {
    for (const userId of left) {
      try {
        const result = await deps.db.transaction(async (tx) => {
          await lockUser(tx, userId);
          return work(tx, userId);
        });
        count?.(result);
      } catch (err) {
        failed += 1;
        logUserFailed(deps.logger, job, userId, err);
      }
    }
  };
  await Promise.all(Array.from({ length: atOnce }, takeNext));
  return failed ? { failed } : {};
}

/** For a job that loops on its own lock. Codes only: a database error carries the row's values. */
export function logUserFailed(logger: Logger, job: string, userId: string, err: unknown) {
  logger.error(
    { code: 'job_user_failed', job, user_id: userId, ...errorFields(err) },
    'job failed for one user; the others go on',
  );
}
