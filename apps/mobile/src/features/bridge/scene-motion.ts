/**
 * How the bridge and its character move. Each piece runs once, from 0 to 1 on the UI thread, and then
 * rests. When it may not move (Reduce Motion, or nobody can see it) it goes straight to its end, so it
 * comes back settled and never replays (motion-haptics.md §6.3, §8).
 */
import { useReduceMotion } from '@paisaroll/ui';
import { useEffect, useState, type ComponentRef, type RefObject } from 'react';
import { AccessibilityInfo, AppState, Dimensions, type View } from 'react-native';
import {
  ReduceMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
  type WithTimingConfig,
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

export interface Timing {
  /** Milliseconds before it starts. */
  delay?: number;
  duration: number;
  easing: WithTimingConfig['easing'];
}

export function useProgress(
  move: boolean | null,
  { delay = 0, duration, easing }: Timing,
): SharedValue<number> {
  const progress = useSharedValue(0);
  useEffect(() => {
    if (move === null) return;
    // Reanimated only reads the phone's setting when the app starts, so `move` decides instead.
    const reduceMotion = ReduceMotion.Never;
    progress.set(
      move && progress.get() < 1
        ? withDelay(delay, withTiming(1, { duration, easing, reduceMotion }), reduceMotion)
        : 1,
    );
  }, [move, delay, duration, easing, progress]);
  return progress;
}

const LOOK_EVERY_MS = 250;

/**
 * Whether `view` is scrolled out of the window. Only looked at while something may be moving: for
 * `forMs` from the start, and again each time `change` does. Until it has been measured: in view.
 */
export function useOutOfView(
  view: RefObject<ComponentRef<typeof View> | null>,
  forMs: number,
  change: unknown,
) {
  const [out, setOut] = useState(false);
  useEffect(() => {
    const look = () =>
      view.current?.measureInWindow((_x, y, _width, height) => {
        if (height > 0) setOut(y + height <= 0 || y >= Dimensions.get('window').height);
      });
    look();
    const again = setInterval(look, LOOK_EVERY_MS);
    const stop = setTimeout(() => clearInterval(again), forMs);
    return () => {
      clearInterval(again);
      clearTimeout(stop);
    };
  }, [view, forMs, change]);
  return out;
}
