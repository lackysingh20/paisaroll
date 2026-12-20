import type { DbOrTx } from '../../core/db';
import type { Clock } from '../../core/clock';
import { scheduleNotification } from './store';

/** N04's dedupe key: one push per export. */
export function exportReadyKey(exportId: string) {
  return `N04:${exportId}`;
}

/**
 * N04, "Your data is ready" (notifications §2.1): WS2's export job calls it after each file is
 * ready (`JobDeps.exportReadyNotice`). It plans a push due now; the dispatcher sends it at the next
 * allowed slot (class T: quiet hours respected, no daily cap, no switch), and skips it if the file
 * is no longer there to download by then.
 */
export async function sendExportReadyNotice(
  deps: { db: DbOrTx; clock: Pick<Clock, 'now'> },
  userId: string,
  { exportId }: { exportId: string },
) {
  const now = deps.clock.now();
  await scheduleNotification(deps.db, {
    userId,
    kind: 'N04',
    dedupeKey: exportReadyKey(exportId),
    scheduledFor: now,
    at: now,
  });
}
