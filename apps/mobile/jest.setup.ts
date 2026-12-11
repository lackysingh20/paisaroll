jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  performAndroidHapticsAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Error: 'error' },
  AndroidHaptics: { Segment_Tick: 'segment-tick', Confirm: 'confirm', Reject: 'reject' },
}));

// MMKV is a Nitro native module; tests get an in-memory store with the same API, one per id.
jest.mock('react-native-mmkv', () => {
  const stores = new Map<string, Map<string, string | number | boolean>>();
  return {
    createMMKV: ({ id = 'mmkv.default' }: { id?: string } = {}) => {
      const items = stores.get(id) ?? new Map<string, string | number | boolean>();
      stores.set(id, items);
      const typed =
        <T>(type: string) =>
        (k: string) => {
          const v = items.get(k);
          return typeof v === type ? (v as T) : undefined;
        };
      return {
        getString: typed<string>('string'),
        getBoolean: typed<boolean>('boolean'),
        set: (k: string, v: string | number | boolean) => void items.set(k, v),
        remove: (k: string) => items.delete(k),
        clearAll: () => items.clear(),
      };
    },
  };
});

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

// The connection listener that triggers sync on reconnect; tests drive sync directly.
jest.mock('expo-network', () => ({
  addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })),
}));

// Telemetry SDKs (native, and ESM inside): stubs, so screens and layouts render in tests. Tests
// that check telemetry mock them with their own fakes.
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  setUser: jest.fn(),
  captureMessage: jest.fn(),
}));
jest.mock('posthog-react-native', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    capture: jest.fn(),
    optOut: jest.fn(),
    reset: jest.fn(),
    flush: jest.fn(async () => undefined),
  })),
}));
