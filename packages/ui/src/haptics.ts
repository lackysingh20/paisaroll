import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** The haptic map (Plan §5.5). Features never call expo-haptics directly. */
export type HapticEvent =
  /** Chip or segment change. */
  | 'selection'
  /** A spend was saved. */
  | 'spendSaved'
  | 'error'
  /** The reveal or a level-up: exactly one success. */
  | 'celebrate';

let enabled = true;

/**
 * The global haptics on/off setting (You → Settings, Plan §3 G), held in memory. The app saves it
 * in its preferences store and applies it at launch (apps/mobile `core/prefs`).
 */
export function setHapticsEnabled(value: boolean): void {
  enabled = value;
}

export function isHapticsEnabled(): boolean {
  return enabled;
}

function play(event: HapticEvent): Promise<void> {
  const android = Platform.OS === 'android';
  switch (event) {
    case 'selection':
      return android
        ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick)
        : Haptics.selectionAsync();
    case 'spendSaved':
      return android
        ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    case 'error':
      return android
        ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Reject)
        : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    case 'celebrate':
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }
}

/** Plays a haptic if the user hasn't turned them off. Haptics are optional, so failures are ignored. */
export function haptic(event: HapticEvent): void {
  if (!enabled) return;
  play(event).catch(() => undefined);
}
