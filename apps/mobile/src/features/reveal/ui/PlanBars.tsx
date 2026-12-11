/**
 * PlanBar, plan variant (components.md §17): five labelled bars with the value printed. Each row is
 * one element read as "Emergency, seven thousand five hundred rupees a month". A real ₹0 shows an
 * empty track. On the fresh reveal the bars wipe in over `xlong` after 300 ms; Reduce Motion: no wipe.
 */
import { durations, easings, radii } from '@paisaroll/design-tokens';
import { AmountText, Text, useTheme } from '@paisaroll/ui';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import type { PlanRow } from '../model/copy';

const WIPE_DELAY = 300;

export function PlanBars({ rows, wipe }: { rows: PlanRow[]; wipe: boolean }) {
  const { colors } = useTheme();
  const [progress] = useState(() => new Animated.Value(wipe ? 0 : 1));
  const total = rows.reduce((sum, r) => sum + r.paise, 0);

  useEffect(() => {
    if (!wipe) return;
    Animated.timing(progress, {
      toValue: 1,
      delay: WIPE_DELAY,
      duration: durations.xlong,
      easing: Easing.bezier(...easings.emphasizedDecelerate),
      useNativeDriver: true,
    }).start();
  }, [wipe, progress]);

  return (
    <View style={styles.rows}>
      {rows.map((row) => (
        <View
          key={row.key}
          accessible
          accessibilityLabel={row.a11y}
          style={styles.row}
          testID={`plan-${row.key}`}
        >
          <View style={styles.top}>
            <Text variant="headline" style={styles.label}>
              {row.label}
            </Text>
            <AmountText paise={row.paise} variant="amountM" />
          </View>
          <View style={[styles.track, { backgroundColor: colors.tint }]}>
            <Animated.View
              style={[
                styles.fill,
                {
                  width: `${total ? (row.paise / total) * 100 : 0}%`,
                  backgroundColor: colors.primary,
                  transform: [{ scaleX: progress }],
                },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: 16 },
  row: { gap: 8 },
  top: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 },
  label: { flexShrink: 1 },
  track: { height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radii.pill, transformOrigin: 'left' },
});
