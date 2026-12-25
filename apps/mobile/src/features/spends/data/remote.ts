/**
 * Server reads for WS8's online-only screens (goals, bills): fetched whenever the screen gains
 * focus, with the last copy kept for offline reads (offline-sync §1, §3). Writes stay with each
 * screen, because they need internet and say so.
 */
import { randomUUID } from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ApiError, type ApiClient } from '@/core/api';
import { useOnline } from '@/core/network/useOnline';
import { useOutbox, type SnapshotKey } from '@/core/outbox';
import { useSession } from '@/core/session/SessionProvider';
import { errorShownOf, type ErrorShown } from '@/core/telemetry/screens';

export type RemoteState<T> =
  | { kind: 'loading' }
  | { kind: 'signedOut' }
  /** `offline`: this is the last copy saved, because the phone is offline or the server couldn't be reached. */
  | { kind: 'ready'; data: T; offline: boolean }
  | { kind: 'offline' }
  /**
   * `message` is the server's user-facing text (api.md rule 4), empty when it sent none. `failure`
   * is the code with `retryable` from the HTTP status, for `error_shown`.
   */
  | { kind: 'error'; code: string; message: string; failure: ErrorShown };

export interface RemoteCache<T> {
  read(): T | undefined;
  save(value: T): void;
}

const memory = new Map<string, unknown>();
/** Goes up when a session ends, so an answer still on its way isn't kept for the next user. */
let session = 0;
/**
 * Says later whether the session is still the one that asked. Outside the hook on purpose: the React
 * Compiler takes a module variable read in a hook as constant, and the check would always pass.
 */
export function sessionCheck(): () => boolean {
  const mine = session;
  return () => mine === session;
}

/**
 * A copy kept in memory for this app session, for data with no snapshot key in the outbox.
 */
export function memoryCache<T>(key: string): RemoteCache<T> {
  return { read: () => memory.get(key) as T | undefined, save: (v) => void memory.set(key, v) };
}

/** A copy kept in the encrypted database, so it survives a restart; none until that is open. */
export function useSnapshotCache<T>(key: SnapshotKey): RemoteCache<T> | undefined {
  const outbox = useOutbox();
  return useMemo(
    () =>
      outbox
        ? {
            read: () => outbox.snapshot<T>(key)?.value,
            save: (value) => outbox.saveSnapshot(key, value),
          }
        : undefined,
    [outbox, key],
  );
}

/** A session ended: its copies go (`useForgetUser`). */
export function forgetMemory(): void {
  session++;
  memory.clear();
}

/** For tests. */
export function resetMemoryCacheForTests(): void {
  memory.clear();
}

/** The server's code for a failed call; "network" when it couldn't be reached. */
export function errorCode(e: unknown): string {
  return e instanceof ApiError ? e.code : 'network';
}

/** The state for a load that failed with nothing saved: offline, or the server's error in full. */
export function loadFailure(
  e: unknown,
): Extract<RemoteState<never>, { kind: 'offline' | 'error' }> {
  const code = errorCode(e);
  if (code === 'network') return { kind: 'offline' };
  return {
    kind: 'error',
    code,
    message: e instanceof ApiError ? e.message : '',
    failure: errorShownOf(e),
  };
}

export function useRemote<T>(
  /** Refetches when it changes, e.g. a goal id. */
  key: string,
  load: (api: ApiClient) => Promise<T>,
  cache?: RemoteCache<T>,
): { state: RemoteState<T>; refresh: () => void; set: (data: T) => void } {
  const { status, userId, api } = useSession();
  const online = useOnline();
  // With whose it is: a screen can stay mounted while someone else signs in.
  const [held, setHeld] = useState<{ userId: string | null; state: RemoteState<T> }>(() => {
    const cached = cache?.read();
    return {
      userId,
      state:
        cached === undefined
          ? { kind: 'loading' }
          : { kind: 'ready', data: cached, offline: false },
    };
  });
  const own: RemoteState<T> = held.userId === userId ? held.state : { kind: 'loading' };
  // The database can open after the request was sent, or even failed: its copy still shows.
  const missing = own.kind !== 'ready';
  const copy = useMemo(() => (missing ? cache?.read() : undefined), [missing, cache]);
  const state: RemoteState<T> =
    copy === undefined ? own : { kind: 'ready', data: copy, offline: own.kind !== 'loading' };
  /** An answer that came before the database opened. */
  const unsaved = useRef<{ userId: string | null; data: T } | null>(null);
  const latest = useRef(0);
  const loadRef = useRef(load);
  const cacheRef = useRef(cache);
  // Runs before the focus effect below, so a fetch always uses this render's loader and cache.
  useEffect(() => {
    loadRef.current = load;
    cacheRef.current = cache;
    if (!cache || !unsaved.current) return;
    if (unsaved.current.userId === userId) cache.save(unsaved.current.data);
    unsaved.current = null;
  });

  const refresh = useCallback(() => {
    if (status !== 'signedIn') return;
    const call = ++latest.current;
    const sameSession = sessionCheck();
    const setState = (next: RemoteState<T>) => setHeld({ userId, state: next });
    loadRef.current(api).then(
      (data) => {
        if (call !== latest.current || !sameSession()) return;
        if (cacheRef.current) cacheRef.current.save(data);
        else unsaved.current = { userId, data };
        setState({ kind: 'ready', data, offline: false });
      },
      (e: unknown) => {
        if (call !== latest.current) return;
        const cached = cacheRef.current?.read();
        if (cached !== undefined) return setState({ kind: 'ready', data: cached, offline: true });
        setState(loadFailure(e));
      },
    );
    // `key` is a dependency so a new key fetches again.
  }, [status, userId, api, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = useCallback(
    (data: T) => {
      latest.current++;
      cacheRef.current?.save(data);
      setHeld({ userId, state: { kind: 'ready', data, offline: false } });
    },
    [userId],
  );

  useFocusEffect(refresh);
  // The phone going offline with the screen open counts too: actions wait at once (screens.md, O).
  const shown = useMemo<RemoteState<T>>(
    () => (state.kind === 'ready' && !online ? { ...state, offline: true } : state),
    [state, online],
  );
  if (status === 'signedOut') return { state: { kind: 'signedOut' }, refresh, set };
  return { state: shown, refresh, set };
}

/**
 * One UUID per user action, reused on retries (contract IdempotencyHeaders). From expo-crypto:
 * Hermes has no Web Crypto `crypto.randomUUID`.
 */
export function newIdempotencyKey(): string {
  return randomUUID();
}
