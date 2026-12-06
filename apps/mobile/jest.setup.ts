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
