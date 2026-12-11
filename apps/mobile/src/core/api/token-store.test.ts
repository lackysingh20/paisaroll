import * as SecureStore from 'expo-secure-store';

import { createSecureTokenStore } from './token-store';

jest.mock('expo-secure-store', () => {
  const items = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'this-device-only',
    getItemAsync: jest.fn(async (k: string) => items.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void items.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void items.delete(k)),
  };
});

const session = { accessToken: 'a', accessExpiresAt: 1, refreshToken: 'r', userId: 'u' };

describe('secure token store', () => {
  it('round-trips the session through secure storage, this device only', async () => {
    await createSecureTokenStore().save(session);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'paisaroll.session.v1',
      JSON.stringify(session),
      { keychainAccessible: 'this-device-only' },
    );
    // A fresh store (a new launch) reads it back.
    expect(await createSecureTokenStore().load()).toEqual(session);
  });

  it('caches after the first read and forgets on clear', async () => {
    const store = createSecureTokenStore();
    await store.save(session);
    (SecureStore.getItemAsync as jest.Mock).mockClear();
    await store.load();
    expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
    await store.clear();
    expect(await store.load()).toBeNull();
    expect(await createSecureTokenStore().load()).toBeNull();
  });

  it('keeps the old session in memory when the Keychain write fails', async () => {
    const store = createSecureTokenStore();
    await store.save(session);
    (SecureStore.setItemAsync as jest.Mock).mockRejectedValueOnce(new Error('Keychain locked'));
    const next = { ...session, accessToken: 'b', refreshToken: 'r2' };
    await expect(store.save(next)).rejects.toThrow('Keychain locked');
    // Memory and storage still agree, so the next launch sees the same tokens.
    expect(await store.load()).toEqual(session);
  });

  it('keeps the session in memory when the Keychain delete fails', async () => {
    const store = createSecureTokenStore();
    await store.save(session);
    (SecureStore.deleteItemAsync as jest.Mock).mockRejectedValueOnce(new Error('Keychain locked'));
    await expect(store.clear()).rejects.toThrow('Keychain locked');
    expect(await store.load()).toEqual(session);
  });
});
