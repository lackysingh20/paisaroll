import { Platform } from 'react-native';

// React Native's own no-animations mode for tests: a timing reaches its end at once, so tests see
// what the screen settles on (jest-expo leaves it off). Motion itself is tested by the calls made.
Object.defineProperty(Platform, 'isDisableAnimations', { get: () => true });

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  performAndroidHapticsAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Error: 'error' },
  AndroidHaptics: { Segment_Tick: 'segment-tick', Confirm: 'confirm', Reject: 'reject' },
}));

// MMKV is a Nitro native module; tests get an in-memory store with the same API, one per id. Data
// survives a reopen within a test (a restart) and is emptied before each test.
jest.mock('react-native-mmkv', () => {
  const stores = new Map<string, Map<string, string | number | boolean>>();
  return {
    __emptyAllForTests: () => stores.forEach((items) => items.clear()),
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
        getAllKeys: () => [...items.keys()],
        clearAll: () => items.clear(),
      };
    },
  };
});

// Keychain/Keystore: an in-memory stand-in, emptied before each test.
jest.mock('expo-secure-store', () => {
  const items = new Map<string, string>();
  return {
    __emptyAllForTests: () => items.clear(),
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'this-device-only',
    getItemAsync: jest.fn(async (k: string) => items.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void items.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void items.delete(k)),
  };
});

// Each test starts on a clean phone. A test file may replace these mocks with its own.
beforeEach(() => {
  jest.requireMock<{ __emptyAllForTests?: () => void }>('expo-secure-store').__emptyAllForTests?.();
  const mmkv = jest.requireMock<{
    __emptyAllForTests?: () => void;
    createMMKV: (o: { id: string }) => { set: (k: string, v: string) => void };
  }>('react-native-mmkv');
  if (!mmkv.__emptyAllForTests) return;
  mmkv.__emptyAllForTests();
  // An existing install, so a saved session survives launch (src/core/install.ts; install.test.ts
  // covers the first launch).
  mmkv.createMMKV({ id: 'paisaroll.install' }).set('installed', '1');
});

jest.mock('expo-screen-capture', () => ({
  usePreventScreenCapture: jest.fn(),
  enableAppSwitcherProtectionAsync: jest.fn(async () => undefined),
  disableAppSwitcherProtectionAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-application', () => ({
  nativeApplicationVersion: '1.0.0',
  getInstallReferrerAsync: jest.fn(async () => ''),
}));

// jest-expo stubs native modules to return undefined; ids need real random bytes (contract `Uuid`).
jest.mock('expo-crypto', () => ({
  getRandomBytes: jest.fn((n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n))),
  randomUUID: jest.fn(() => globalThis.crypto.randomUUID()),
}));

// The connection listener that triggers sync on reconnect; tests drive sync directly.
jest.mock('expo-network', () => ({
  addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })),
  // Online unless a test says otherwise (core/network/useOnline).
  getNetworkStateAsync: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
}));

// Notification taps: none, unless a test makes one (core/push/notification-taps.test.tsx).
jest.mock('@/core/push/notification-responses', () => ({
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  clearLastNotificationResponse: jest.fn(),
  useLastNotificationResponse: jest.fn(() => null),
}));

// This phone's push token: notifications not allowed, unless a test says otherwise
// (core/push/use-push-token.test.tsx).
jest.mock('@/core/push/expo-push', () => ({
  addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
  getExpoPushTokenAsync: jest.fn(async () => ({ type: 'expo', data: 'ExponentPushToken[test]' })),
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
  setAutoServerRegistrationEnabledAsync: jest.fn(async () => undefined),
  unregisterForNotificationsAsync: jest.fn(async () => undefined),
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

// renderRouter loads the layouts, the tabs and the opened screen inside the first test that renders.
// With a cold Jest cache on a busy machine, compiling them takes longer than that test's timeout; it
// then failed and left its app mounted for the next test. Load the routes before the first test
// instead: in a hook, so the file's own mocks are in place, and only in files that use the router's
// test library. All of them, so whichever screens a file's tests open are ready.
jest.mock('expo-router/testing-library', () => {
  const library = jest.requireActual<typeof import('expo-router/testing-library')>(
    'expo-router/testing-library',
  );
  globalThis.beforeAll(() => {
    const routes = library.getMockContext('./src/app');
    routes.keys().forEach((file: string) => routes(file));
  });
  // The library passes a folder with overrides on without file names' endings, and the router then
  // refuses `+native-intent`, which it only knows by its full name. The same files as a plain list
  // of modules keep it.
  const renderRouter: typeof library.renderRouter = (context, options) => {
    if (typeof context !== 'object' || !('appDir' in context)) {
      return library.renderRouter(context, options);
    }
    const { appDir, overrides } = context as { appDir: string; overrides: Record<string, never> };
    const files = library.getMockContext(appDir);
    const modules = files
      .keys()
      .map((file: string) => [file.replace(/^\.\/|\.\w+$/g, ''), files(file)] as const);
    return library.renderRouter({ ...Object.fromEntries(modules), ...overrides }, options);
  };
  return Object.create(library, { renderRouter: { value: renderRouter, enumerable: true } });
});

// `renderRouter({ initialUrl: '/plan' })` starts a test on a route: a place in the app, not a link
// from the phone, so the link filter leaves it alone. Links with a scheme are filtered as in the app.
// core/links/incoming.test.tsx uses the filter as it is.
jest.mock('@/app/+native-intent', () => {
  const real = jest.requireActual<typeof import('@/app/+native-intent')>('@/app/+native-intent');
  return {
    redirectSystemPath: (link: { path: string; initial: boolean }) =>
      link.initial && link.path.startsWith('/') ? link.path : real.redirectSystemPath(link),
  };
});

// The swipe itself runs on native gestures and Reanimated, which Jest has neither of: the stand-in
// draws the row and the buttons behind it.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: ({
      children,
      renderRightActions,
    }: import('react-native-gesture-handler/ReanimatedSwipeable').SwipeableProps) =>
      createElement(
        View,
        null,
        renderRightActions?.({} as never, {} as never, { close: jest.fn() } as never),
        children,
      ),
  };
});
