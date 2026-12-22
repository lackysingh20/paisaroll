import { useState } from 'react';

import { useMotionValue } from './useMotionValue';
import { useReduceMotion } from './useReduceMotion';

/** How far a step's content shifts (motion-haptics.md §5, quiz step). */
const SHIFT = 16;

/**
 * Next and Back in a stepped flow: the new step's content fades in with a 16dp shift in the
 * direction of travel, over `medium` (Reduce Motion: a `short` fade). Put `style` on an
 * `Animated.View` around the content. `null` while the step isn't known yet; the first one appears
 * in place. `previous` is the step it came from, for StepProgress' `from`.
 */
export function useStepMotion(step: number | null) {
  const reduceMotion = useReduceMotion();
  const [nav, setNav] = useState({ step, previous: step, turn: 0 });
  if (step !== nav.step) {
    const first = nav.step === null;
    setNav({ step, previous: first ? step : nav.step, turn: first ? nav.turn : nav.turn + 1 });
  }
  const { turn, previous } = nav;
  const progress = useMotionValue(turn, {
    duration: 'medium',
    easing: 'emphasizedDecelerate',
    reduced: { duration: 'short', easing: 'standard' },
  });
  const shift = reduceMotion ? 0 : SHIFT * Math.sign((nav.step ?? 0) - (previous ?? 0));
  // Each turn runs from turn - 1 to turn, so new content is already hidden in its first frame.
  const across = (from: number, to: number) =>
    progress.interpolate({
      inputRange: [turn - 1, turn],
      outputRange: [from, to],
      extrapolate: 'clamp',
    });
  return {
    previous,
    style: { opacity: across(0, 1), transform: [{ translateX: across(shift, 0) }] },
  };
}
