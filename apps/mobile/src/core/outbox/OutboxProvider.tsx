import { addNetworkStateListener } from 'expo-network';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { getDeviceId, type ApiClient } from '@/core/api';
import { deleteUserDatabase, openUserDatabase, type OpenedDatabase } from '@/core/db';
import { useSession } from '@/core/session/SessionProvider';

import { createCaughtUpTracker } from './caught-up';
import { startScheduler } from './scheduler';
import { createOutboxStore } from './store';
import { createSyncEngine, type SyncEngineDeps } from './sync';
import { createSyncEvents } from './sync-events';
import type { Outbox } from './types';

/** The signed-in user's outbox, or null (signed out, or still opening). Tests may provide a fake. */
export const OutboxContext = createContext<Outbox | null>(null);

export function useOutbox(): Outbox | null {
  return useContext(OutboxContext);
}

export interface OutboxOptions {
  /** A poison event was set aside (offline-sync §11): report the code, never data. */
  onStuck?: (code: string) => void;
  /** Spends that waited for the network have synced (I10, `caught-up.ts`). */
  onCaughtUp?: (spends: number) => void;
  /** A queued deposit crossed a goal milestone when it synced (sync.ts `onMilestone`). */
  onMilestone?: SyncEngineDeps['onMilestone'];
}

/** Wires the store, the sync engine and the scheduler to one open database. */
export function startOutbox(opened: OpenedDatabase, api: ApiClient, options: OutboxOptions = {}) {
  const store = createOutboxStore(opened.db, { now: Date.now });
  const syncEvents = createSyncEvents({ status: store.status, now: Date.now });
  const engine = createSyncEngine({
    db: opened.db,
    api,
    store,
    deviceId: getDeviceId,
    onStuck: (code) => {
      syncEvents.stuck();
      options.onStuck?.(code);
    },
    onMilestone: options.onMilestone,
  });
  engine.recover();
  const caughtUp = createCaughtUpTracker({
    pendingSpendIds: store.pendingSpendIds,
    isSynced: (id) => store.getEntry(id)?.syncState === 'synced',
    onCaughtUp: (spends) => options.onCaughtUp?.(spends),
  });
  const scheduler = startScheduler({
    sync: async (options) => {
      syncEvents.before();
      const outcome = await engine.sync(options);
      syncEvents.after(outcome);
      caughtUp.after(outcome);
      return outcome;
    },
    now: Date.now,
    subscribeAppState: (callback) => {
      if (AppState.currentState === 'background') callback(false);
      const subscription = AppState.addEventListener('change', (state) =>
        callback(state === 'active'),
      );
      return () => subscription.remove();
    },
    subscribeOnline: (callback) => {
      const subscription = addNetworkStateListener((state) =>
        callback(Boolean(state.isInternetReachable ?? state.isConnected), state.type),
      );
      return () => subscription.remove();
    },
  });

  /** A local write: sync 2 seconds after the last one. */
  const thenSync =
    <A extends unknown[], R>(write: (...args: A) => R) =>
    (...args: A): R => {
      const result = write(...args);
      scheduler.changed();
      return result;
    };

  const outbox: Outbox = {
    wasReset: opened.reset,
    createEntry: thenSync(store.createEntry),
    createEntries: thenSync(store.createEntries),
    updateEntry: thenSync(store.updateEntry),
    deleteEntry: thenSync(store.deleteEntry),
    markNoSpend: thenSync(store.markNoSpend),
    isNoSpendMarked: store.isNoSpendMarked,
    noSpendSyncState: store.noSpendSyncState,
    getEntry: store.getEntry,
    listEntries: store.listEntries,
    queueDeposit: thenSync(store.queueDeposit),
    queuedDeposits: store.queuedDeposits,
    removeDeposit: store.removeDeposit,
    status: store.status,
    snapshot: store.snapshot,
    saveSnapshot: store.saveSnapshot,
    subscribe: store.subscribe,
    syncNow: scheduler.changed,
    async prepareSignOut() {
      await scheduler.flush();
      const { pending, stuck } = store.status();
      return pending + stuck;
    },
  };
  return {
    outbox,
    stop: () => {
      scheduler.stop();
      opened.close();
    },
  };
}

/**
 * Opens the signed-in user's encrypted database and keeps it in sync while signed in. A voluntary
 * sign-out deletes it from the phone; a forced one (another phone signed in) keeps it encrypted
 * for the same user's return (offline-sync.md §12).
 */
export function OutboxProvider({
  children,
  options,
}: {
  children: ReactNode;
  options?: OutboxOptions;
}) {
  const { status, userId, api, signedOutReason } = useSession();
  const [open, setOpen] = useState<{ userId: string; outbox: Outbox } | null>(null);
  const lastUser = useRef<string | null>(null);
  const optionsRef = useRef(options);

  useEffect(() => {
    if (status !== 'signedIn' || !userId) return;
    let cancelled = false;
    let running: ReturnType<typeof startOutbox> | undefined;
    let failed = false;
    lastUser.current = userId;
    const tryOpen = () =>
      openUserDatabase(userId).then(
        (opened) => {
          if (cancelled) {
            opened.close();
            return;
          }
          running = startOutbox(opened, api, optionsRef.current);
          setOpen({ userId, outbox: running.outbox });
        },
        () => {
          // Storage full, for one. The user makes room outside the app, so coming back tries again.
          failed = true;
        },
      );
    void tryOpen();
    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !failed) return;
      failed = false;
      void tryOpen();
    });
    return () => {
      cancelled = true;
      appState.remove();
      running?.stop();
      // Closed now: the same user signing back in must wait for the new one.
      setOpen(null);
    };
  }, [status, userId, api]);

  useEffect(() => {
    // Signing out here or deleting the account removes the database; a forced sign-out keeps it.
    const leaving = signedOutReason === 'user' || signedOutReason === 'account_deleted';
    if (status === 'signedOut' && leaving && lastUser.current) {
      deleteUserDatabase(lastUser.current);
      lastUser.current = null;
    }
  }, [status, signedOutReason]);

  const outbox = status === 'signedIn' && open?.userId === userId ? open.outbox : null;
  return <OutboxContext value={outbox}>{children}</OutboxContext>;
}
