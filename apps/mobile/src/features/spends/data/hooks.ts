import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, useSyncExternalStore } from 'react';

import { ApiError, unwrap } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';

import type { TrackerSummary } from '../model/summary';
import type { Outbox } from '@/core/outbox';
import { errorShownOf, type ErrorShown } from '@/core/telemetry/screens';

/**
 * The outbox for reading in render: a new object after every change (a local write or a sync).
 * The React Compiler caches a call on an unchanged object, so reading through the stable outbox
 * would show old rows (journeys J12: "Waiting to sync" after the spend had synced). Hand the
 * stable `outbox` to anything that subscribes or fetches.
 */
export function useLiveOutbox(outbox: Outbox | null): Outbox | null {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!outbox) return () => {};
      return outbox.subscribe(() => {
        views.set(outbox, { ...outbox });
        onChange();
      });
    },
    [outbox],
  );
  return useSyncExternalStore(subscribe, () => (outbox ? (views.get(outbox) ?? outbox) : null));
}
const views = new WeakMap<Outbox, Outbox>();

export type SummaryState =
  | { kind: 'loading' }
  /** Signed out, or setup not done (404 tracker_not_set_up). */
  | { kind: 'notSetUp' }
  /** `offline`: the server couldn't be reached and this is the last copy saved on the phone. */
  | { kind: 'ready'; summary: TrackerSummary; offline: boolean }
  | { kind: 'offline' }
  | { kind: 'error'; failure: ErrorShown };

/**
 * The money card's server values (`GET /tracker/summary`), fetched whenever the screen gains focus
 * and kept as the `tracker` snapshot for offline reads (offline-sync §3).
 */
export function useTrackerSummary(outbox: Outbox | null): {
  state: SummaryState;
  refresh: () => void;
} {
  const { status, api } = useSession();
  const [state, setState] = useState<SummaryState>(() => {
    const cached = outbox?.snapshot<TrackerSummary>('tracker');
    return cached ? { kind: 'ready', summary: cached.value, offline: false } : { kind: 'loading' };
  });
  const latest = useRef(0);

  const refresh = useCallback(() => {
    if (status === 'loading') return;
    if (status === 'signedOut') {
      setState({ kind: 'notSetUp' });
      return;
    }
    // Signed in with the local store still opening: wait for it rather than show Set up.
    if (!outbox) return;
    const call = ++latest.current;
    unwrap(api.GET('/tracker/summary')).then(
      (summary) => {
        if (call !== latest.current) return;
        outbox.saveSnapshot('tracker', summary);
        setState({ kind: 'ready', summary, offline: false });
      },
      (e: unknown) => {
        if (call !== latest.current) return;
        const code = e instanceof ApiError ? e.code : 'network';
        if (code === 'tracker_not_set_up') return setState({ kind: 'notSetUp' });
        const cached = outbox.snapshot<TrackerSummary>('tracker');
        if (cached) return setState({ kind: 'ready', summary: cached.value, offline: true });
        setState(
          code === 'network' ? { kind: 'offline' } : { kind: 'error', failure: errorShownOf(e) },
        );
      },
    );
  }, [status, api, outbox]);

  useFocusEffect(refresh);
  // Signed out needs no fetch and no focus: a tab mounted under a flow never shows a skeleton.
  return { state: status === 'signedOut' ? { kind: 'notSetUp' } : state, refresh };
}
