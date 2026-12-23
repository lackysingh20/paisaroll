import { logWarning } from '../log';
import type { SyncOutcome } from './sync';

/** Offline-sync §11 (Proposed values). */
export const DEBOUNCE_MS = 2_000;
export const FOREGROUND_INTERVAL_MS = 15 * 60_000;

export interface SchedulerDeps {
  sync: () => Promise<SyncOutcome>;
  now: () => number;
  /** Calls back with true when the app comes to the foreground, false when it leaves. */
  subscribeAppState: (callback: (active: boolean) => void) => () => void;
  /** Calls back with whether the internet is reachable. */
  subscribeOnline: (callback: (online: boolean) => void) => () => void;
  /** Sync can't continue without a new sign-in (401 after a refresh, or 403). */
  onStopped?: (reason: string) => void;
}

export interface Scheduler {
  /** A local change: sync 2 seconds after the last one. */
  changed: () => void;
  /** Sync now, e.g. before a voluntary sign-out. */
  flush: () => Promise<SyncOutcome>;
  stop: () => void;
}

/**
 * When sync runs (offline-sync.md §11): at launch, 2 seconds after a change, on foreground, when
 * the connection comes back, every 15 minutes in the foreground, and when a backoff ends.
 * Background sync is not attempted (the OS may not run it).
 */
export function startScheduler(deps: SchedulerDeps): Scheduler {
  let stopped = false;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let interval: ReturnType<typeof setInterval> | undefined;
  let wasOnline: boolean | undefined;

  async function run(): Promise<SyncOutcome> {
    clearTimeout(retry);
    let outcome: SyncOutcome;
    try {
      outcome = await deps.sync();
    } catch (e) {
      // E.g. the database closed during sign-out; the next trigger tries again. The name only:
      // a query error's message can carry entry values (apps/api rule: outcome codes, no data).
      logWarning('sync_failed', e instanceof Error ? e.name : typeof e);
      return { state: 'done' };
    }
    if (stopped) return outcome;
    if (outcome.state === 'waiting') {
      retry = setTimeout(run, Math.max(0, outcome.retryAt - deps.now()));
    } else if (outcome.state === 'stopped') {
      deps.onStopped?.(outcome.reason);
    }
    return outcome;
  }

  const trigger = () => {
    if (!stopped) void run();
  };

  const unsubscribeAppState = deps.subscribeAppState((active) => {
    clearInterval(interval);
    if (!active) return;
    trigger();
    interval = setInterval(trigger, FOREGROUND_INTERVAL_MS);
  });
  const unsubscribeOnline = deps.subscribeOnline((online) => {
    if (online && wasOnline === false) trigger();
    wasOnline = online;
  });
  trigger();

  return {
    changed() {
      if (stopped) return;
      clearTimeout(debounce);
      debounce = setTimeout(trigger, DEBOUNCE_MS);
    },
    flush: run,
    stop() {
      stopped = true;
      clearTimeout(debounce);
      clearTimeout(retry);
      clearInterval(interval);
      unsubscribeAppState();
      unsubscribeOnline();
    },
  };
}
