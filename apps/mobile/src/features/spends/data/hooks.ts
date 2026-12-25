import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { ApiError, unwrap } from '@/core/api';
import { useOnline } from '@/core/network/useOnline';
import { useSession } from '@/core/session/SessionProvider';

import { onPhoneClock, type TrackerSummary } from '../model/summary';
import type { Outbox } from '@/core/outbox';
import { errorShownOf, type ErrorShown } from '@/core/telemetry/screens';
import { closeActionToast } from '@paisaroll/ui';

import { isBeingDeleted, subscribeDeletes } from './deletes';

/**
 * The outbox for reading in render: a new object after every change (a local write or a sync), and
 * without the entries whose Undo toast is still open.
 * The React Compiler caches a call on an unchanged object, so reading through the stable outbox
 * would show old rows (journeys J12: "Waiting to sync" after the spend had synced). Hand the
 * stable `outbox` to anything that subscribes or fetches.
 */
export function useLiveOutbox(outbox: Outbox | null): Outbox | null {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!outbox) return () => {};
      const changed = () => {
        views.set(outbox, viewOf(outbox));
        onChange();
      };
      const stops = [outbox.subscribe(changed), subscribeDeletes(changed)];
      return () => stops.forEach((stop) => stop());
    },
    [outbox],
  );
  return useSyncExternalStore(subscribe, () => {
    if (!outbox) return null;
    const view = views.get(outbox) ?? viewOf(outbox);
    views.set(outbox, view);
    return view;
  });
}
const views = new WeakMap<Outbox, Outbox>();

function viewOf(outbox: Outbox): Outbox {
  return {
    ...outbox,
    listEntries: (range) => outbox.listEntries(range).filter((e) => !isBeingDeleted(e.id)),
    markNoSpend: (day) => {
      // The day looks empty while its last entry waits for Undo: that delete has to come first.
      closeActionToast();
      outbox.markNoSpend(day);
    },
  };
}

export type SummaryState =
  | { kind: 'loading' }
  /** Signed out, or setup not done (404 tracker_not_set_up). */
  | { kind: 'notSetUp' }
  /** `offline`: this is the last copy saved, because the phone is offline or the server couldn't be reached. */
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
  const { status, userId, api } = useSession();
  const online = useOnline();
  // With whose it is: a tab can stay mounted while someone else signs in.
  const [held, setHeld] = useState<{ userId: string | null; state: SummaryState }>(() => {
    const cached = outbox?.snapshot<TrackerSummary>('tracker');
    return {
      userId,
      state: cached
        ? { kind: 'ready', summary: cached.value, offline: false }
        : { kind: 'loading' },
    };
  });
  const state: SummaryState = held.userId === userId ? held.state : { kind: 'loading' };
  const latest = useRef(0);

  const refresh = useCallback(() => {
    if (status !== 'signedIn') return;
    // Signed in with the local store still opening: wait for it rather than show Set up.
    if (!outbox) return;
    const call = ++latest.current;
    const setState = (next: SummaryState) => setHeld({ userId, state: next });
    const askedAt = Date.now();
    unwrap(api.GET('/tracker/summary')).then(
      (answer) => {
        if (call !== latest.current) return;
        const summary = onPhoneClock(answer, askedAt);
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
  }, [status, userId, api, outbox]);

  useFocusEffect(refresh);
  // The phone going offline with the screen open counts too (screens.md, O).
  const shown = useMemo<SummaryState>(
    () => (state.kind === 'ready' && !online ? { ...state, offline: true } : state),
    [state, online],
  );
  // Signed out needs no fetch and no focus: a tab mounted under a flow never shows a skeleton.
  return { state: status === 'signedOut' ? { kind: 'notSetUp' } : shown, refresh };
}
