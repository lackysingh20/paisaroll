/**
 * Whether the phone has a connection, for actions that need internet (PRD §3.2; offline-sync §1).
 * Reads `expo-network` (ADR 0307) once for the whole app: one read and one listener while any
 * screen asks, so every screen sees the same answer. Unknown counts as online: the request itself
 * still says so if it can't reach the server, so nothing is blocked on a guess.
 */
import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';
import { useSyncExternalStore } from 'react';

// `isConnected` only: Android's `isInternetReachable` waits for the system's validation check, which
// can fail on a working network (an emulator on a local api), and would block the action.
const reachable = (s: NetworkState) => s.isConnected ?? true;

let online = true;
const listeners = new Set<() => void>();
let subscription: { remove(): void } | null = null;

function set(next: boolean) {
  if (next === online) return;
  online = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!subscription) {
    let heard = false;
    subscription = addNetworkStateListener((s) => {
      heard = true;
      set(reachable(s));
    });
    getNetworkStateAsync().then(
      // A change heard meanwhile is newer than this read.
      (s) => {
        if (!heard) set(reachable(s));
      },
      () => undefined,
    );
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      subscription?.remove();
      subscription = null;
      online = true;
    }
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, () => online);
}
