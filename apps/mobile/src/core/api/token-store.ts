import * as SecureStore from 'expo-secure-store';

import type { StoredSession, TokenStore } from './auth-fetch';

export const SESSION_KEY = 'paisaroll.session.v1';

/** Keychain / Keystore, this device only: never synced or restored from a backup. */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/**
 * Session tokens in secure storage, cached in memory after the first read. Storage is written
 * first, so a failed write never leaves memory holding tokens the next launch won't find.
 */
export function createSecureTokenStore(): TokenStore {
  let cache: StoredSession | null | undefined;
  return {
    async load() {
      if (cache !== undefined) return cache;
      const raw = await SecureStore.getItemAsync(SESSION_KEY, OPTIONS);
      cache = raw ? (JSON.parse(raw) as StoredSession) : null;
      return cache;
    },
    async save(session) {
      await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session), OPTIONS);
      cache = session;
    },
    async clear() {
      await SecureStore.deleteItemAsync(SESSION_KEY, OPTIONS);
      cache = null;
    },
  };
}
