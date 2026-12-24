import { track } from '@/core/telemetry/analytics';
import { durationBand, offlineHoursBand } from '@/core/telemetry/bands';

import type { SyncOutcome } from './sync';
import type { SyncStatus } from './types';

/**
 * `sync_completed` and `sync_failed` (events.md §4.1): counts and bands, never what was saved. How
 * long it was offline is how long the oldest change had waited. A try that will be made again is not
 * a failure, so reason `network` is never sent: with no connection there are always more tries.
 */
export function createSyncEvents(deps: {
  status: () => Pick<SyncStatus, 'pending' | 'oldestPendingAt'>;
  now: () => number;
}) {
  /** The changes on their way: since the first try, whichever sync gets them through. */
  let sending: { n: number; since: number; oldest: number } | null = null;
  return {
    before() {
      const { pending, oldestPendingAt } = deps.status();
      if (pending === 0) return;
      const at = deps.now();
      sending ??= { n: 0, since: at, oldest: oldestPendingAt ?? at };
      sending.n = Math.max(sending.n, pending);
    },
    after(outcome: SyncOutcome) {
      if (outcome.state === 'stopped') track('sync_failed', { reason: 'auth' });
      if (outcome.state !== 'done' || !sending || deps.status().pending > 0) return;
      track('sync_completed', {
        entries_n: sending.n,
        duration_band: durationBand(deps.now() - sending.since),
        was_offline_hours: offlineHoursBand(sending.since - sending.oldest),
      });
      sending = null;
    },
    /** The server kept refusing one change, so it was set aside (offline-sync §11). */
    stuck: () => track('sync_failed', { reason: 'server' }),
  };
}
