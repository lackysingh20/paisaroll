/**
 * One animated number that follows `target` with the motion tokens (motion-haptics.md §2–3). Used by
 * every component whose motion is "go from here to there"; loops (Skeleton, ListeningRing) aren't.
 */
import { durations, easings, type DurationName, type EasingName } from '@paisaroll/design-tokens';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';

import { useMotionSetting } from './useReduceMotion';

export interface Motion {
  duration: DurationName;
  easing: EasingName;
}

export interface MotionOptions extends Motion {
  /** Where it starts when the component mounts. Default: at `target`, so mounting doesn't animate. */
  from?: number;
  /** Under Reduce Motion: a fade's own timing. Default: jump to the end. */
  reduced?: Motion;
  /** Called when `target` is reached, by motion or by a jump. */
  onEnd?: () => void;
  /** `false` only where layout is animated (a single row's height, motion-haptics.md §11 rule 2). */
  nativeDriver?: boolean;
}

export function useMotionValue(target: number, options: MotionOptions): Animated.Value {
  const setting = useMotionSetting();
  const [start] = useState(() => ({ target, value: new Animated.Value(options.from ?? target) }));
  const { value } = start;
  /** The last target it went to, and whether it's still on the way. */
  const last = useRef({ target: options.from ?? target, moving: false });
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    const state = last.current;
    const same = state.target === target;
    // An entrance waits for the setting; it takes a moment to read.
    if (setting === null && target === start.target) return;
    if (same && !state.moving) return;
    const { duration, easing, reduced, nativeDriver = true } = latest.current;
    const motion = setting ? reduced : { duration, easing };
    const end = () => {
      state.moving = false;
      latest.current.onEnd?.();
    };
    state.target = target;
    // Still moving to the same target: the setting changed on the way, so jump to the end (§8.3).
    if (setting === null || !motion || same) {
      value.setValue(target);
      end();
      return;
    }
    state.moving = true;
    const [x1, y1, x2, y2] = easings[motion.easing];
    const run = Animated.timing(value, {
      toValue: target,
      duration: durations[motion.duration],
      easing: Easing.bezier(x1, y1, x2, y2),
      useNativeDriver: nativeDriver,
    });
    run.start(({ finished }) => {
      if (finished) end();
    });
    return () => run.stop();
  }, [target, setting, start, value]);

  return value;
}
