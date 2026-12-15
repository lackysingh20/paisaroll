import * as SecureStore from 'expo-secure-store';

import { uuidv7 } from '../ids';

export const DEVICE_ID_KEY = 'paisaroll.device.v1';

/** Keychain / Keystore, this device only: a backup or a new phone never carries it over. */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

let deviceId: string | undefined;

/**
 * Reads this install's device id (contract `deviceId`; auth-sessions.md §5), making a UUIDv7 the
 * first time. Runs once at launch, after `forgetPreviousInstall()`, so a reinstall gets a new id
 * even though the iOS Keychain outlives an uninstall. If secure storage can't be read (e.g. before
 * the first unlock), the id lives in memory for this launch only.
 */
export async function loadDeviceId(): Promise<string> {
  if (deviceId) return deviceId;
  try {
    const stored = await SecureStore.getItemAsync(DEVICE_ID_KEY, OPTIONS);
    if (stored) return (deviceId = stored);
    const made = uuidv7();
    await SecureStore.setItemAsync(DEVICE_ID_KEY, made, OPTIONS);
    return (deviceId = made);
  } catch {
    return (deviceId = uuidv7());
  }
}

/** The id `loadDeviceId()` read at launch. */
export function getDeviceId(): string {
  if (!deviceId) throw new Error('getDeviceId() called before loadDeviceId() finished');
  return deviceId;
}

export function resetDeviceIdForTests(): void {
  deviceId = undefined;
}
