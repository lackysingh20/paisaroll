import { Platform } from 'react-native';

// React Native's own no-animations mode for tests: a timing reaches its end at once, so tests see
// what the screen settles on (jest-expo leaves it off). Motion itself is tested by the calls made.
Object.defineProperty(Platform, 'isDisableAnimations', { get: () => true });

// expo-haptics calls into native code; tests assert which helper ran.
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  performAndroidHapticsAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  AndroidHaptics: { Segment_Tick: 'segment-tick', Confirm: 'confirm', Reject: 'reject' },
}));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
