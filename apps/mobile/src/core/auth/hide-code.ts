import {
  disableAppSwitcherProtectionAsync,
  enableAppSwitcherProtectionAsync,
  usePreventScreenCapture,
} from 'expo-screen-capture';
import { useEffect } from 'react';
import { Platform } from 'react-native';

/** Screens now showing a code. The library counts capture blocks by key, but not the blur. */
let showing = 0;

/**
 * For every screen that shows a one-time code (PRD §3.7 rule 1): blocks screenshots and recordings,
 * and hides the screen in the app switcher. On Android `FLAG_SECURE` does both; iOS needs the blur
 * as well (conflict-log 107, M9). Give each screen its own `key`, so that leaving one doesn't lift
 * the block of another that is still open under it.
 */
export function useHideCode(key: string): void {
  usePreventScreenCapture(key);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    // A failed blur must not break sign-in; the capture block above still holds.
    const ignore = () => undefined;
    showing += 1;
    if (showing === 1) enableAppSwitcherProtectionAsync(1).catch(ignore);
    return () => {
      showing -= 1;
      if (showing === 0) disableAppSwitcherProtectionAsync().catch(ignore);
    };
  }, []);
}
