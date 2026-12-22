/**
 * The filled part of a goal bar; put it in the bar's track (overflow hidden). After a deposit it
 * grows from the old value to the new one over `medium`, `standard` (motion-haptics.md §5). It never
 * shrinks with motion; Reduce Motion: instant.
 */
import { radii } from '@paisaroll/design-tokens';
import { useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { useTheme } from './theme';
import { useMotionValue } from './useMotionValue';

export function ProgressFill({ percent }: { percent: number }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const at = useMotionValue(percent, { duration: 'medium', easing: 'standard' });
  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      testID="progress-fill-area"
    >
      {/* At its final width, slid left by what is still to come: a transform, not layout. */}
      <Animated.View
        testID="progress-fill"
        style={[
          styles.fill,
          {
            width: `${percent}%`,
            backgroundColor: colors.primary,
            transform: [
              {
                translateX: at.interpolate({
                  inputRange: [percent - 100, percent],
                  outputRange: [0 - width, 0],
                  extrapolate: 'clamp',
                }),
              },
            ],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({ fill: { height: '100%', borderRadius: radii.pill } });
