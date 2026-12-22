import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * The phone's Reduce Motion (iOS) / Remove animations (Android) setting; `null` until the first
 * read resolves, so an entrance can wait for it instead of starting the wrong way.
 */
export function useMotionSetting(): boolean | null {
  const [reduced, setReduced] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) setReduced(value);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

/**
 * Whether the phone's Reduce Motion (iOS) / Remove animations (Android) setting is on.
 * Updates live when the setting changes; Reanimated's hook only reads it at start.
 * Assumes reduced until the first read resolves, so nothing moves before we know.
 */
export function useReduceMotion(): boolean {
  return useMotionSetting() !== false;
}
