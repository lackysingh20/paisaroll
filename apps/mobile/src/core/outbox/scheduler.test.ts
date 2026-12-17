import { startScheduler, type SchedulerDeps } from './scheduler';
import type { SyncOutcome } from './sync';

const DONE: SyncOutcome = { state: 'done' };

function setup(outcomes: SyncOutcome[] = []) {
  let appState: ((active: boolean) => void) | undefined;
  let online: ((isOnline: boolean) => void) | undefined;
  const sync = jest.fn(async () => outcomes.shift() ?? DONE);
  const onStopped = jest.fn();
  const deps: SchedulerDeps = {
    sync,
    now: () => Date.now(),
    subscribeAppState: (cb) => {
      appState = cb;
      return () => (appState = undefined);
    },
    subscribeOnline: (cb) => {
      online = cb;
      return () => (online = undefined);
    },
    onStopped,
  };
  const scheduler = startScheduler(deps);
  return {
    scheduler,
    sync,
    onStopped,
    setActive: (active: boolean) => appState?.(active),
    setOnline: (isOnline: boolean) => online?.(isOnline),
    subscribed: () => appState !== undefined && online !== undefined,
  };
}

/** Lets the sync promise settle between timer steps. */
const settle = () => jest.advanceTimersByTimeAsync(0);

beforeEach(() => jest.useFakeTimers({ now: Date.parse('2026-12-05T08:00:00Z') }));
afterEach(() => jest.useRealTimers());

describe('sync scheduler (offline-sync §11)', () => {
  it('syncs at launch, then 2 seconds after the last change', async () => {
    const { scheduler, sync } = setup();
    await settle();
    expect(sync).toHaveBeenCalledTimes(1);
    scheduler.changed();
    await jest.advanceTimersByTimeAsync(1500);
    scheduler.changed(); // debounced: the clock starts again
    await jest.advanceTimersByTimeAsync(1999);
    expect(sync).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(sync).toHaveBeenCalledTimes(2);
  });

  it('syncs on foreground, and every 15 minutes only while in the foreground', async () => {
    const { sync, setActive } = setup();
    await settle();
    setActive(true);
    await settle();
    expect(sync).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(15 * 60_000);
    expect(sync).toHaveBeenCalledTimes(3);
    setActive(false);
    await jest.advanceTimersByTimeAsync(60 * 60_000);
    expect(sync).toHaveBeenCalledTimes(3);
  });

  it('syncs when the connection comes back, not on every network event', async () => {
    const { sync, setOnline } = setup();
    await settle();
    setOnline(true);
    await settle();
    expect(sync).toHaveBeenCalledTimes(1);
    setOnline(false);
    setOnline(true);
    await settle();
    expect(sync).toHaveBeenCalledTimes(2);
  });

  it('tries again when the backoff says, and stops for a session problem', async () => {
    const retryAt = Date.now() + 8_000;
    const { sync, onStopped } = setup([
      { state: 'waiting', retryAt },
      { state: 'stopped', reason: 'unauthorized' },
    ]);
    await settle();
    await jest.advanceTimersByTimeAsync(7_999);
    expect(sync).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(sync).toHaveBeenCalledTimes(2);
    expect(onStopped).toHaveBeenCalledWith('unauthorized');
  });

  it('flush() syncs now and reports the outcome', async () => {
    const { scheduler, sync } = setup();
    await settle();
    await expect(scheduler.flush()).resolves.toEqual(DONE);
    expect(sync).toHaveBeenCalledTimes(2);
  });

  it('a sync that throws (e.g. the database closed) is contained', async () => {
    const { scheduler, sync } = setup();
    sync.mockRejectedValueOnce(new Error('Access to closed resource'));
    await settle();
    await expect(scheduler.flush()).resolves.toEqual(DONE);
  });

  it('a sync that throws leaves a trace with the error name only, never its message', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const { scheduler, sync } = setup();
      await settle();
      sync.mockRejectedValueOnce(new TypeError('amount 120 note lunch'));
      await scheduler.flush();
      expect(warn).toHaveBeenCalledWith('sync_failed', 'TypeError');
      expect(JSON.stringify(warn.mock.calls)).not.toContain('lunch');
    } finally {
      warn.mockRestore();
    }
  });

  it('stop() unsubscribes and cancels every timer', async () => {
    const { scheduler, sync, subscribed, setActive } = setup();
    await settle();
    setActive(true);
    await settle();
    scheduler.changed();
    scheduler.stop();
    expect(subscribed()).toBe(false);
    await jest.advanceTimersByTimeAsync(60 * 60_000);
    expect(sync).toHaveBeenCalledTimes(2);
  });
});
