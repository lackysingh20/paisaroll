/**
 * A goal milestone crossed by a queued deposit when it syncs (owner, 2026-12-23; CL 95), shown
 * with the same sheet as a deposit saved online (PRD §7.6 rule 8). The outbox's `onMilestone`
 * (root layout) calls `showGoalMilestone`; `GoalMilestoneHost` sits beside the toast host. One at
 * a time: a later one waits until the open sheet closes.
 */
import { useSyncExternalStore } from 'react';

import { MilestoneSheet, type Saved } from './ui/MilestoneSheet';

let queue: Saved[] = [];
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function showGoalMilestone(saved: Saved): void {
  queue = [...queue, saved];
  notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function GoalMilestoneHost() {
  const shown = useSyncExternalStore(subscribe, () => queue[0] ?? null);
  return (
    <MilestoneSheet
      saved={shown}
      onClosed={() => {
        queue = queue.slice(1);
        notify();
      }}
    />
  );
}

export function resetGoalMilestoneForTests(): void {
  queue = [];
  notify();
}
