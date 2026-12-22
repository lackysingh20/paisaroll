/**
 * The clock behind the bridge's and the character's motion. Everything they do is read off one value
 * that runs once from 0 to `end` milliseconds on the UI thread and then rests, so it can all jump to
 * its last frame together: under Reduce Motion, and when it can't be seen (motion-haptics.md §6.3:
 * it comes back settled and never replays).
 */
import { useReduceMotion } from '@paisaroll/ui';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import {
  Easing,
  ReduceMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

/**
 * True: move. False: show the last frame. Null: Reduce Motion isn't known yet, so hold the first one.
 */
export function useMayMove(paused: boolean): boolean | null {
  const reduced = useReduceMotion();
  const [known, setKnown] = useState(false);
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    let mounted = true;
    // `useReduceMotion` says "reduced" until it has read the setting; this tells the two apart.
    AccessibilityInfo.isReduceMotionEnabled().then(() => {
      if (mounted) setKnown(true);
    });
    const subscription = AppState.addEventListener('change', (state) =>
      setActive(state === 'active'),
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  if (paused || !active) return false;
  return known ? !reduced : null;
}

export function useClock(end: number, move: boolean | null): SharedValue<number> {
  const ms = useSharedValue(0);
  useEffect(() => {
    if (move === null) return;
    const left = end - ms.get();
    // The clock itself is even; what is read off it is eased. Reanimated only reads the phone's
    // setting when the app starts, so `move` decides instead.
    ms.set(
      move && left > 0
        ? withTiming(end, {
            duration: left,
            easing: Easing.linear,
            reduceMotion: ReduceMotion.Never,
          })
        : end,
    );
  }, [end, move, ms]);
  return ms;
}
