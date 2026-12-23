/**
 * The quiz slider (components.md §4, AmountInput "Quiz"). Positions map to a coarse, non-linear scale.
 * The track can be tapped as well as dragged (WCAG 2.5.7), the thumb follows the finger with no
 * animation, a vertical swipe scrolls the page without picking anything, and screen readers adjust it one step at a time with the value read in words.
 * Built on React Native's responder props so it needs no gesture-handler root. Promoted from WS7's quiz
 * folder; `testID` also names the track, fill and thumb (`{testID}-track` …).
 */
import {
  boxShadow,
  disabledOpacity,
  durations,
  easings,
  radii,
  touchTarget,
} from '@paisaroll/design-tokens';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';

import { useTheme } from './theme';
import { useFocusRing } from './useFocusRing';
import { useReduceMotion } from './useReduceMotion';

const TRACK = 8;
const THUMB = 28;
/** Movement (pt) before a touch counts as a drag or a scroll rather than a tap. */
const SLOP = 10;

export interface SliderProps {
  /** Number of positions. */
  steps: number;
  /** null: untouched or "Not sure" — no thumb, nothing filled. */
  index: number | null;
  onChange: (index: number) => void;
  /** Dimmed while "Not sure" is chosen; still usable (dragging deselects it). */
  dimmed?: boolean;
  accessibilityLabel: string;
  /** The current value in words, or "Not sure". */
  valueText: string;
  testID?: string;
}

export function Slider({
  steps,
  index,
  onChange,
  dimmed,
  accessibilityLabel,
  valueText,
  testID,
}: SliderProps) {
  const { colors, scheme } = useTheme();
  const reduceMotion = useReduceMotion();
  const { focus, ring } = useFocusRing();
  const [width, setWidth] = useState(0);
  const last = steps - 1;
  const fraction = index === null || last <= 0 ? 0 : index / last;

  const [position] = useState(() => new Animated.Value(fraction));
  const dragging = useRef(false);
  // Nothing is picked until the gesture shows what it is: a tap (picks on release), a horizontal
  // drag (follows the finger) or a vertical swipe (the page scrolling, which picks nothing). So
  // scrolling the quiz over a slider never fills in an amount (PRD §4.3 rule 3: no pre-filled amounts).
  // locationX drifts once the finger leaves the view on Android, so moves are measured from the
  // first touch with pageX.
  const gesture = useRef({
    x: 0,
    pageX: 0,
    pageY: 0,
    mode: 'pending' as 'pending' | 'drag' | 'scroll',
  });

  // A typed value moves the thumb over `short` (components.md §4); a drag or Reduce Motion jumps.
  useEffect(() => {
    if (dragging.current || reduceMotion) {
      position.setValue(fraction);
      return;
    }
    Animated.timing(position, {
      toValue: fraction,
      duration: durations.short,
      easing: Easing.bezier(...easings.standard),
      useNativeDriver: false,
    }).start();
  }, [fraction, position, reduceMotion]);

  function pick(x: number) {
    if (width <= 0 || last <= 0) return;
    const span = Math.max(1, width - THUMB);
    const next = Math.min(last, Math.max(0, Math.round(((x - THUMB / 2) / span) * last)));
    if (next !== index) onChange(next);
  }

  function end() {
    dragging.current = false;
    gesture.current.mode = 'pending';
  }

  // Plain responder props (no PanResponder object), so the handlers always see the current props.
  const touch = {
    onStartShouldSetResponder: () => true,
    // Only a touch that starts on the slider; a scroll passing over it is left alone.
    onMoveShouldSetResponder: () => false,
    // Keep a horizontal drag; anything else may go to the page scroll.
    onResponderTerminationRequest: () => gesture.current.mode !== 'drag',
    onResponderGrant: (e: GestureResponderEvent) => {
      const { locationX, pageX, pageY } = e.nativeEvent;
      gesture.current = { x: locationX, pageX, pageY, mode: 'pending' };
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const g = gesture.current;
      const dx = e.nativeEvent.pageX - g.pageX;
      const dy = e.nativeEvent.pageY - g.pageY;
      if (g.mode === 'pending') {
        if (Math.abs(dx) >= SLOP && Math.abs(dx) > Math.abs(dy)) {
          g.mode = 'drag';
          dragging.current = true;
        } else if (Math.abs(dy) >= SLOP) {
          g.mode = 'scroll';
        }
      }
      if (g.mode === 'drag') pick(g.x + dx);
    },
    onResponderRelease: () => {
      if (gesture.current.mode === 'pending') pick(gesture.current.x);
      end();
    },
    onResponderTerminate: end,
  };

  function onAction(e: AccessibilityActionEvent) {
    const start = index ?? -1;
    if (e.nativeEvent.actionName === 'increment') onChange(Math.min(last, start + 1));
    if (e.nativeEvent.actionName === 'decrement')
      onChange(Math.max(0, start === -1 ? 0 : start - 1));
  }

  const usable = Math.max(0, width - THUMB);
  const thumbLeft = position.interpolate({ inputRange: [0, 1], outputRange: [0, usable] });
  const fillWidth = position.interpolate({ inputRange: [0, 1], outputRange: [0, usable] });

  return (
    <View
      testID={testID}
      accessible
      {...focus}
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: valueText }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={onAction}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.hit, dimmed && styles.dimmed, ring]}
      {...touch}
    >
      <View
        pointerEvents="none"
        testID={testID ? `${testID}-track` : undefined}
        style={[styles.track, { backgroundColor: colors['border.control'] }]}
      />
      {index !== null && (
        <>
          <Animated.View
            pointerEvents="none"
            testID={testID ? `${testID}-fill` : undefined}
            style={[styles.fill, { backgroundColor: colors.primary, width: fillWidth }]}
          />
          <Animated.View
            pointerEvents="none"
            testID={testID ? `${testID}-thumb` : undefined}
            style={[
              styles.thumb,
              {
                left: thumbLeft,
                backgroundColor: colors.bg,
                borderColor: colors.primary,
                boxShadow: scheme === 'light' ? boxShadow('level1') : undefined,
              },
            ]}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hit: { height: touchTarget, justifyContent: 'center' },
  dimmed: { opacity: disabledOpacity },
  track: {
    position: 'absolute',
    left: THUMB / 2,
    right: THUMB / 2,
    height: TRACK,
    borderRadius: radii.pill,
  },
  fill: { position: 'absolute', left: THUMB / 2, height: TRACK, borderRadius: radii.pill },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: 3,
  },
});
