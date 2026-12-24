import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

export const DB_KEY = 'paisaroll.dbkey.v1';

/** Keychain / Keystore, this device only, like the session (offline-sync.md §3). */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

let loading: Promise<string> | null = null;

/** The SQLCipher key: 32 random bytes as hex, made on first use and kept for the install. */
export function loadDatabaseKey(): Promise<string> {
  // Shared by calls at the same time: two of them would each make a key, and the second would lock
  // the first one's database.
  loading ??= loadOrMakeKey().finally(() => (loading = null));
  return loading;
}

async function loadOrMakeKey(): Promise<string> {
  const existing = await SecureStore.getItemAsync(DB_KEY, OPTIONS);
  if (existing) return existing;
  const key = Array.from(getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(DB_KEY, key, OPTIONS);
  return key;
}
