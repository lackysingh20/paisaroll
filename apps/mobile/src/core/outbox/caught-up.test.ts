import { createCaughtUpTracker } from './caught-up';

// I10 (notifications.md): "All caught up. {n} spends synced." after offline spends reach the
// server. PROPOSED: only after a sync that couldn't reach the server, counting spends only.
function setup(pending: string[]) {
  const state = { pending: [...pending], synced: new Set<string>() };
  const calls: number[] = [];
  const tracker = createCaughtUpTracker({
    pendingSpendIds: () => state.pending,
    isSynced: (id) => state.synced.has(id),
    onCaughtUp: (n) => calls.push(n),
  });
  const syncAll = () => {
    state.pending.forEach((id) => state.synced.add(id));
    state.pending = [];
  };
  return { state, calls, tracker, syncAll };
}

describe('caught-up tracker', () => {
  it('stays quiet when a sync goes through the first time', () => {
    const { calls, tracker, syncAll } = setup(['a']);
    syncAll();
    tracker.after({ state: 'done' });
    expect(calls).toEqual([]);
  });

  it('counts the spends that waited for the network, once they sync', () => {
    const { calls, tracker, syncAll } = setup(['a', 'b']);
    tracker.after({ state: 'waiting', retryAt: 1 });
    syncAll();
    tracker.after({ state: 'done' });
    expect(calls).toEqual([2]);
  });

  it('includes spends added while still offline', () => {
    const { state, calls, tracker, syncAll } = setup(['a']);
    tracker.after({ state: 'waiting', retryAt: 1 });
    state.pending.push('b');
    tracker.after({ state: 'waiting', retryAt: 2 });
    syncAll();
    tracker.after({ state: 'done' });
    expect(calls).toEqual([2]);
  });

  it('leaves out a spend deleted before it synced, and says nothing if none synced', () => {
    const { state, calls, tracker } = setup(['a']);
    tracker.after({ state: 'waiting', retryAt: 1 });
    state.pending = [];
    tracker.after({ state: 'done' });
    expect(calls).toEqual([]);
  });

  it('says it once', () => {
    const { calls, tracker, syncAll } = setup(['a']);
    tracker.after({ state: 'waiting', retryAt: 1 });
    syncAll();
    tracker.after({ state: 'done' });
    tracker.after({ state: 'done' });
    expect(calls).toEqual([1]);
  });

  it('forgets on a stop (signed out on this phone)', () => {
    const { calls, tracker, syncAll } = setup(['a']);
    tracker.after({ state: 'waiting', retryAt: 1 });
    tracker.after({ state: 'stopped', reason: 'unauthorized' });
    syncAll();
    tracker.after({ state: 'done' });
    expect(calls).toEqual([]);
  });
});
