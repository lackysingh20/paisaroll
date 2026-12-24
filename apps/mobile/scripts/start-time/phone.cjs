/**
 * Stand-ins for what the phone gives the app's JavaScript, just enough for the release bundle to
 * start and draw its first screen in Node. They answer nothing useful: no session, empty storage.
 * When an update of React Native or a native module breaks the measurement, the missing piece
 * goes here.
 */
const g = globalThis;
const timers = {
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  setImmediate,
  queueMicrotask,
};
const later = setTimeout;

const DIMENSIONS = { width: 1080, height: 2340, scale: 3, fontScale: 1, densityDpi: 480 };
const INSETS = {
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
  frame: { x: 0, y: 0, width: 360, height: 780 },
};
const CONSTANTS = {
  PlatformConstants: {
    isTesting: false,
    reactNativeVersion: { major: 0, minor: 85, patch: 0 },
    Version: 36,
    Release: '16',
    uiMode: 'normal',
  },
  DeviceInfo: {
    Dimensions: { windowPhysicalPixels: DIMENSIONS, screenPhysicalPixels: DIMENSIONS },
  },
  SourceCode: { scriptURL: 'file:///index.android.bundle' },
  I18nManager: { isRTL: false, doLeftAndRightSwapInRTL: true, localeIdentifier: 'en_IN' },
  StatusBarManager: { HEIGHT: 24, DEFAULT_BACKGROUND_COLOR: 0 },
  RNCSafeAreaContext: { initialWindowMetrics: INSETS },
};
const METHODS = {
  Appearance: { getColorScheme: () => 'light' },
  NativeMicrotasksCxx: { queueMicrotask },
  NativeIdleCallbacksCxx: {
    requestIdleCallback: (run) =>
      later(() => run({ timeRemaining: () => 10, didTimeout: false }), 1),
  },
};
/** Development tools and Expo Go: a release build has none of them. */
const ABSENT = new Set([
  'EXDevLauncher',
  'ExpoUpdates',
  'ExpoGo',
  'ExpoDevMenu',
  'NativeUnimoduleProxy',
  'ExpoObserve',
  'ExpoAppMetrics',
]);

/** An object whose every method exists; `find` gives the ones that matter. */
const anything = (find) => {
  const made = {};
  return new Proxy(made, {
    get(_, key) {
      if (typeof key === 'symbol' || key === 'then') return undefined;
      return (made[key] ??= find(key) ?? (() => undefined));
    },
    has: () => true,
  });
};
const byName = (absent, make) => {
  const made = {};
  return new Proxy(made, {
    get: (_, name) =>
      typeof name === 'symbol' || absent.has(name) ? undefined : (made[name] ??= make(name)),
  });
};

class EventEmitter {
  addListener() {
    return { remove() {} };
  }
  removeListener() {}
  removeAllListeners() {}
  emit() {}
  listenerCount() {
    return 0;
  }
}
class SharedObject extends EventEmitter {
  release() {}
}
class SharedRef extends SharedObject {}
class NativeModule extends EventEmitter {}

/** Native classes: `new`, `extends` and a plain call all work. */
function nativeClass() {
  const Made = function () {
    return Reflect.construct(SharedObject, [], new.target ?? SharedObject);
  };
  Made.prototype = Object.create(SharedObject.prototype);
  return Made;
}

const EXPO = {
  ExponentConstants: {
    manifest: JSON.stringify({ name: 'PaisaRoll', slug: 'paisaroll', scheme: 'paisaroll' }),
    executionEnvironment: 'bare',
    statusBarHeight: 24,
    systemFonts: [],
  },
  ExpoLocalization: {
    getLocales: () => [
      { languageCode: 'en', languageTag: 'en-IN', regionCode: 'IN', textDirection: 'ltr' },
    ],
    getCalendars: () => [{ timeZone: 'Asia/Kolkata' }],
  },
};
function expoModule(name) {
  const module = Object.assign(new NativeModule(), EXPO[name]);
  return new Proxy(module, {
    get(_, key) {
      if (key in module || typeof key === 'symbol') return module[key];
      if (key === 'then') return undefined;
      if (key.includes('DynamicColor')) return () => null;
      if (/^[A-Z][a-z]/.test(key)) return (module[key] = nativeClass());
      return (module[key] = key.endsWith('Async') ? async () => null : () => undefined);
    },
  });
}

function keyValueStore() {
  const values = new Map();
  const get = (key) => values.get(key);
  return {
    id: 'store',
    set: (key, value) => values.set(key, value),
    getString: get,
    getNumber: get,
    getBoolean: get,
    contains: (key) => values.has(key),
    remove: (key) => values.delete(key),
    getAllKeys: () => [...values.keys()],
    clearAll: () => values.clear(),
    addOnValueChangedListener: () => ({ remove() {} }),
  };
}

/** Installs everything; `onDraw(nodes)` hears each tree the app draws. */
exports.installPhone = function installPhone({ nitroVersion, onDraw }) {
  g.window = g.global = g.self = g;
  // React Native replaces the timers with ones a phone drives. Keep Node's.
  for (const [name, value] of Object.entries(timers))
    Object.defineProperty(g, name, { configurable: true, get: () => value, set() {} });
  g.requestAnimationFrame = (run) => later(() => run(performance.now()), 16);
  g.cancelAnimationFrame = clearTimeout;
  g.nativePerformanceNow = () => performance.now();
  g.nativeLoggingHook = () => undefined;

  g.RN$Bridgeless = true;
  g.nativeModuleProxy = byName(ABSENT, (name) =>
    anything((key) =>
      key === 'getConstants' ? () => CONSTANTS[name] ?? {} : METHODS[name]?.[key],
    ),
  );
  g.__turboModuleProxy = (name) => g.nativeModuleProxy[name];
  g.__nativeComponentRegistry__hasComponent = () => true;
  const callable = {};
  g.RN$registerCallableModule = (name, get) => (callable[name] = get);
  const errors = [];
  g.RN$registerExceptionListener = () => undefined;
  g.RN$handleException = (error) => errors.push(error);

  g.expo = {
    EventEmitter,
    SharedObject,
    SharedRef,
    NativeModule,
    getViewConfig: () => ({ validAttributes: {}, directEventTypes: {} }),
    uuidv4: () => '00000000-0000-4000-8000-000000000000',
    modules: byName(ABSENT, expoModule),
    installOnUIRuntime() {},
  };
  const worklets = () =>
    anything((key) =>
      key.startsWith('getStaticFeatureFlag') ? () => false : (value) => ({ value }),
    );
  g.__workletsModuleProxy = worklets();
  g.__reanimatedModuleProxy = worklets();
  g.__RUNTIME_KIND = 1;
  const nitro = {
    createMMKV: keyValueStore,
    getDefaultMMKVInstanceId: () => 'mmkv.default',
    createPlatformContext: () => ({ getBaseDirectory: () => '/data' }),
  };
  g.NitroModulesProxy = {
    version: nitroVersion,
    createHybridObject: () => anything((key) => nitro[key]),
    hasHybridObject: () => true,
    box: (value) => ({ unbox: () => value }),
  };

  // Fabric: a tree of plain objects.
  const node = (tag, view, _root, props, fiber) => ({ tag, view, props, fiber, children: [] });
  const fabric = {
    createNode: node,
    cloneNode: (n) => ({ ...n }),
    cloneNodeWithNewChildren: (n) => ({ ...n, children: [] }),
    cloneNodeWithNewProps: (n, props) => ({ ...n, props: { ...n.props, ...props } }),
    cloneNodeWithNewChildrenAndProps: (n, props) => ({
      ...n,
      props: { ...n.props, ...props },
      children: [],
    }),
    createChildSet: () => [],
    appendChild: (parent, child) => (parent.children.push(child), parent),
    appendChildToSet: (set, child) => set.push(child),
    completeRoot: (_root, set) => {
      set.forEach(layOut);
      onDraw(set);
    },
    unstable_DefaultEventPriority: 32,
    unstable_DiscreteEventPriority: 2,
    unstable_ContinuousEventPriority: 8,
    unstable_IdleEventPriority: 268435456,
    unstable_getCurrentEventPriority: () => 32,
  };
  g.nativeFabricUIManager = anything((key) => fabric[key]);
  // The safe area and layout events a phone sends after drawing; nothing is drawn before them.
  const laidOut = new Set();
  function layOut(n) {
    const props = n.fiber?.memoizedProps ?? n.fiber?.pendingProps;
    const send = (handler, nativeEvent) => {
      laidOut.add(n.tag);
      later(() => handler({ nativeEvent }), 0);
    };
    if (props && !laidOut.has(n.tag)) {
      if (props.onInsetsChange) send(props.onInsetsChange, INSETS);
      else if (props.onLayout) send(props.onLayout, { layout: INSETS.frame });
    }
    n.children.forEach(layOut);
  }
  g.nativeRuntimeScheduler = {
    unstable_ImmediatePriority: 1,
    unstable_UserBlockingPriority: 2,
    unstable_NormalPriority: 3,
    unstable_LowPriority: 4,
    unstable_IdlePriority: 5,
    unstable_scheduleCallback(_priority, callback) {
      const task = { callback };
      later(() => {
        let next = task.callback;
        while (typeof next === 'function') next = next(false);
      }, 0);
      return task;
    },
    unstable_cancelCallback: (task) => (task.callback = null),
    unstable_shouldYield: () => false,
    unstable_requestPaint() {},
    unstable_now: () => performance.now(),
    unstable_getCurrentPriorityLevel: () => 3,
  };

  return {
    errors,
    start: () =>
      callable.AppRegistry().runApplication('main', { rootTag: 1, initialProps: {}, fabric: true }),
  };
};
