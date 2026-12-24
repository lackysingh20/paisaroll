import { renderHook } from '@testing-library/react-native';

import { useHideCode } from './hide-code';

/**
 * A screen with a one-time code is blurred in the iOS app switcher (conflict-log 107, M9; PRD §3.7).
 * The real `expo-screen-capture` runs over a stand-in for its native module, as in
 * capture-blocking.test.tsx.
 */
const mockNative = {
  preventScreenCapture: jest.fn(async () => undefined),
  allowScreenCapture: jest.fn(async () => undefined),
  enableAppSwitcherProtection: jest.fn(async (_blur: number) => undefined),
  disableAppSwitcherProtection: jest.fn(async () => undefined),
};
jest.mock('expo-screen-capture', () => jest.requireActual('expo-screen-capture'));
jest.mock('expo-screen-capture/build/ExpoScreenCapture', () => ({
  __esModule: true,
  get default() {
    return mockNative;
  },
}));

beforeEach(() => jest.clearAllMocks());

it('blurs the app switcher fully while the screen is mounted, and blocks capture', async () => {
  const screen = await renderHook(() => useHideCode('a'));
  expect(mockNative.preventScreenCapture).toHaveBeenCalledTimes(1);
  expect(mockNative.enableAppSwitcherProtection).toHaveBeenCalledWith(1);
  expect(mockNative.disableAppSwitcherProtection).not.toHaveBeenCalled();

  await screen.unmount();
  expect(mockNative.disableAppSwitcherProtection).toHaveBeenCalledTimes(1);
  expect(mockNative.allowScreenCapture).toHaveBeenCalledTimes(1);
});

it('keeps the blur until the last screen with a code has closed', async () => {
  const otp = await renderHook(() => useHideCode('otp'));
  const consents = await renderHook(() => useHideCode('consents'));

  await consents.unmount();
  expect(mockNative.disableAppSwitcherProtection).not.toHaveBeenCalled();
  expect(mockNative.allowScreenCapture).not.toHaveBeenCalled();

  await otp.unmount();
  expect(mockNative.disableAppSwitcherProtection).toHaveBeenCalledTimes(1);
});
