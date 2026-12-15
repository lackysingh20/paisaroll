import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError, unwrap } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';

import type { TrackerSummary } from '../model/summary';
import type { Outbox } from '@/core/outbox';

/** Re-renders when the outbox changes (a local write or a sync). */
export function useOutboxVersion(outbox: Outbox | null): number {
  const [version, setVersion] = useState(0);
  useEffect(() => outbox?.subscribe(() => setVersion((v) => v + 1)), [outbox]);
  return version;
}

export type SummaryState =
  | { kind: 'loading' }
  /** Signed out, or setup not done (404 tracker_not_set_up). */
  | { kind: 'notSetUp' }
  /** `offline`: the server couldn't be reached and this is the last copy saved on the phone. */
  | { kind: 'ready'; summary: TrackerSummary; offline: boolean }
  | { kind: 'offline' }
  | { kind: 'error' };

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
    if (status === 'signedOut' || !outbox) {
      setState({ kind: 'notSetUp' });
      return;
    }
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
        setState({ kind: code === 'network' ? 'offline' : 'error' });
      },
    );
  }, [status, api, outbox]);

  useFocusEffect(refresh);
  // Signed out needs no fetch and no focus: a tab mounted under a flow never shows a skeleton.
  return { state: status === 'signedOut' ? { kind: 'notSetUp' } : state, refresh };
}
