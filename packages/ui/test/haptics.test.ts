import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { haptic, isHapticsEnabled, setHapticsEnabled } from '../src';

const setOS = (os: 'ios' | 'android') =>
  Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });

describe('haptics map (Plan §5.5)', () => {
  const original = Platform.OS;
  afterEach(() => {
    jest.clearAllMocks();
    setHapticsEnabled(true);
    setOS(original as 'ios');
  });

  it('iOS: selection, light impact, error, one success', () => {
    setOS('ios');
    haptic('selection');
    haptic('spendSaved');
    haptic('error');
    haptic('celebrate');
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
    expect(Haptics.performAndroidHapticsAsync).not.toHaveBeenCalled();
  });

  it('Android: Segment_Tick, Confirm, Reject, one success', () => {
    setOS('android');
    haptic('selection');
    haptic('spendSaved');
    haptic('error');
    haptic('celebrate');
    const calls = (Haptics.performAndroidHapticsAsync as jest.Mock).mock.calls.map((c) => c[0]);
    expect(calls).toEqual([
      Haptics.AndroidHaptics.Segment_Tick,
      Haptics.AndroidHaptics.Confirm,
      Haptics.AndroidHaptics.Reject,
    ]);
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it('the global setting turns every haptic off', () => {
    setHapticsEnabled(false);
    expect(isHapticsEnabled()).toBe(false);
    haptic('celebrate');
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it('a failing haptic never throws', async () => {
    (Haptics.selectionAsync as jest.Mock).mockRejectedValueOnce(new Error('no taptic engine'));
    expect(() => haptic('selection')).not.toThrow();
    await Promise.resolve();
  });
});
