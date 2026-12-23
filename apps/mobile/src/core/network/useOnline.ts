/**
 * Whether the phone has a connection, for actions that need internet (PRD §3.2; offline-sync §1).
 * Reads `expo-network` (ADR 0307). Unknown counts as online: the request itself still says so if
 * it can't reach the server, so nothing is blocked on a guess.
 */
import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';
import { useEffect, useState } from 'react';

// `isConnected` only: Android's `isInternetReachable` waits for the system's validation check, which
// can fail on a working network (an emulator on a local api), and would block the action.
const reachable = (s: NetworkState) => s.isConnected ?? true;

export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    let active = true;
    getNetworkStateAsync().then(
      (s) => active && setOnline(reachable(s)),
      () => undefined,
    );
    const subscription = addNetworkStateListener((s) => setOnline(reachable(s)));
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return online;
}
