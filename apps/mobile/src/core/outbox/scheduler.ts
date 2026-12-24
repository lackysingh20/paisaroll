import { logWarning } from '../log';
import type { SyncOutcome } from './sync';

/** Offline-sync §11 (Proposed values). */
export const DEBOUNCE_MS = 2_000;
export const FOREGROUND_INTERVAL_MS = 15 * 60_000;

export interface SchedulerDeps {
  /** `retryNow`: don't wait out a back-off that followed no answer (sync.ts). */
  sync: (options: { retryNow: boolean }) => Promise<SyncOutcome>;
  now: () => number;
  /**
   * Calls back with true when the app comes to the foreground, false when it leaves (or at once, for
   * an app started in the background).
   */
  subscribeAppState: (callback: (active: boolean) => void) => () => void;
  /** Calls back with whether the internet is reachable, and through what (Wi-Fi, mobile data). */
  subscribeOnline: (callback: (online: boolean, network?: string) => void) => () => void;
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
 * In the background no sync is started on its own: no retries, no interval. Only a change made just
 * before leaving gets its one try, if the OS lets the app run that long.
 */
export function startScheduler(deps: SchedulerDeps): Scheduler {
  let stopped = false;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let interval: ReturnType<typeof setInterval> | undefined;
  let wasOnline: boolean | undefined;
  let network: string | undefined;
  let waiting = false;
  let active = true;

  async function run(retryNow = false): Promise<SyncOutcome> {
    clearTimeout(retry);
    let outcome: SyncOutcome;
    try {
      outcome = await deps.sync({ retryNow });
    } catch (e) {
      // E.g. the database closed during sign-out; the next trigger tries again. The name only:
      // a query error's message can carry entry values (apps/api rule: outcome codes, no data).
      logWarning('sync_failed', e instanceof Error ? e.name : typeof e);
      return { state: 'done' };
    }
    if (stopped) return outcome;
    waiting = outcome.state === 'waiting';
    if (outcome.state === 'waiting') {
      // Left meanwhile: coming back syncs, and that waits out what is left of the back-off.
      if (active) retry = setTimeout(run, Math.max(0, outcome.retryAt - deps.now()));
    } else if (outcome.state === 'stopped') {
      deps.onStopped?.(outcome.reason);
    }
    return outcome;
  }

  const trigger = (retryNow = false) => {
    if (!stopped) void run(retryNow);
  };

  const everyInterval = () => {
    interval = setInterval(trigger, FOREGROUND_INTERVAL_MS);
  };
  everyInterval();
  const unsubscribeAppState = deps.subscribeAppState((nowActive) => {
    active = nowActive;
    clearInterval(interval);
    clearTimeout(retry);
    if (!active) return;
    trigger(true); // the phone may have changed networks meanwhile
    everyInterval();
  });
  const unsubscribeOnline = deps.subscribeOnline((online, on) => {
    // Wi-Fi to mobile data never says offline. The same network again is only news of its signal.
    const moved = online && on !== undefined && network !== undefined && on !== network;
    if (online) network = on;
    // An app opened offline never hears `false`: it only knows that its sync is waiting.
    const back = online && (wasOnline === false || (wasOnline === undefined && waiting));
    wasOnline = online;
    if (active && (back || (moved && waiting))) trigger(true);
  });
  trigger();

  return {
    changed() {
      if (stopped) return;
      clearTimeout(debounce);
      debounce = setTimeout(trigger, DEBOUNCE_MS);
    },
    flush: () => run(true),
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
