import type { SyncOutcome } from './sync';

/**
 * I10 "All caught up. {n} spends synced." (notifications.md; journeys J12 step 6). PROPOSED: it is
 * said only after a sync that couldn't reach the server, so an ordinary online save stays quiet,
 * and it counts spends (not income, edits or no-spend marks) that waited and have now synced.
 */
export function createCaughtUpTracker(deps: {
  pendingSpendIds: () => string[];
  isSynced: (id: string) => boolean;
  onCaughtUp: (spends: number) => void;
}) {
  let waited = new Set<string>();
  return {
    after(outcome: SyncOutcome) {
      if (outcome.state === 'waiting') {
        for (const id of deps.pendingSpendIds()) waited.add(id);
        return;
      }
      const ids = waited;
      waited = new Set();
      if (outcome.state !== 'done') return;
      const synced = [...ids].filter(deps.isSynced).length;
      if (synced > 0) deps.onCaughtUp(synced);
    },
  };
}
