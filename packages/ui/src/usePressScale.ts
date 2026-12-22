import { Animated } from 'react-native';

import { useMotionValue } from './useMotionValue';
import { useReduceMotion } from './useReduceMotion';

const PRESSED_SCALE = 0.97;

/**
 * Press feedback for Button, IconButton and a pressable Card (motion-haptics.md §5 row 1): scale to
 * 0.97 over `micro`, `standard`. Reduce Motion: no transform; the pressed fill shows the press.
 */
export function usePressScale(pressed: boolean) {
  const reduceMotion = useReduceMotion();
  const scale: Animated.Value = useMotionValue(pressed ? PRESSED_SCALE : 1, {
    duration: 'micro',
    easing: 'standard',
  });
  return reduceMotion ? null : { transform: [{ scale }] };
}
