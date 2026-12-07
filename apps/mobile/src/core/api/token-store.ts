import * as SecureStore from 'expo-secure-store';

import type { StoredSession, TokenStore } from './auth-fetch';

const KEY = 'paisaroll.session.v1';

/** Keychain / Keystore, this device only: never synced or restored from a backup. */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/** Session tokens in secure storage, cached in memory after the first read. */
export function createSecureTokenStore(): TokenStore {
  let cache: StoredSession | null | undefined;
  return {
    async load() {
      if (cache !== undefined) return cache;
      const raw = await SecureStore.getItemAsync(KEY, OPTIONS);
      cache = raw ? (JSON.parse(raw) as StoredSession) : null;
      return cache;
    },
    async save(session) {
      cache = session;
      await SecureStore.setItemAsync(KEY, JSON.stringify(session), OPTIONS);
    },
    async clear() {
      cache = null;
      await SecureStore.deleteItemAsync(KEY, OPTIONS);
    },
  };
}
