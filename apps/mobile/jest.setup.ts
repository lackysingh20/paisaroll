jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  performAndroidHapticsAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Error: 'error' },
  AndroidHaptics: { Segment_Tick: 'segment-tick', Confirm: 'confirm', Reject: 'reject' },
}));

// MMKV is a Nitro native module; tests get an in-memory store with the same API.
jest.mock('react-native-mmkv', () => ({
  createMMKV: () => {
    const items = new Map<string, string | number | boolean>();
    return {
      getString: (k: string) => {
        const v = items.get(k);
        return typeof v === 'string' ? v : undefined;
      },
      set: (k: string, v: string | number | boolean) => void items.set(k, v),
      remove: (k: string) => items.delete(k),
      clearAll: () => items.clear(),
    };
  },
}));

// Keychain/Keystore: an in-memory stand-in shared by every test file in a run.
jest.mock('expo-secure-store', () => {
  const items = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'this-device-only',
    getItemAsync: jest.fn(async (k: string) => items.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void items.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void items.delete(k)),
  };
});

jest.mock('expo-screen-capture', () => ({ usePreventScreenCapture: jest.fn() }));

jest.mock('expo-application', () => ({
  nativeApplicationVersion: '1.0.0',
  getInstallReferrerAsync: jest.fn(async () => ''),
}));

// jest-expo stubs native modules to return undefined; ids need real random bytes (contract `Uuid`).
jest.mock('expo-crypto', () => ({
  getRandomBytes: jest.fn((n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n))),
}));
