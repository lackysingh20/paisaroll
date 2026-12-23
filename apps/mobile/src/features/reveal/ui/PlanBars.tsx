/**
 * PlanBar, plan variant (components.md §17): five labelled bars with the value printed. Each row is
 * one element read as "Emergency, seven thousand five hundred rupees a month". A real ₹0 shows an
 * empty track. On the fresh reveal the bars wipe in over `xlong` after 300 ms; Reduce Motion: no wipe.
 */
import { durations, easings, radii } from '@paisaroll/design-tokens';
import { AmountText, Icon, Text, useTheme, Pressable } from '@paisaroll/ui';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import type { PlanKey, PlanRow } from '../model/copy';

const WIPE_DELAY = 300;

/** Some rows open something (`PlanBreakdown`: Essentials → its buckets, Investing → DIS-3). */
export interface PlanBarAction {
  onPress: () => void;
  hint: string;
}

export function PlanBars({
  rows,
  wipe,
  actions,
}: {
  rows: PlanRow[];
  wipe: boolean;
  actions?: Partial<Record<PlanKey, PlanBarAction>>;
}) {
  const { colors } = useTheme();
  const [progress] = useState(() => new Animated.Value(wipe ? 0 : 1));
  const total = rows.reduce((sum, r) => sum + r.paise, 0);

  useEffect(() => {
    if (!wipe) return progress.setValue(1);
    const run = Animated.timing(progress, {
      toValue: 1,
      delay: WIPE_DELAY,
      duration: durations.xlong,
      easing: Easing.bezier(...easings.emphasizedDecelerate),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [wipe, progress]);

  return (
    <View style={styles.rows}>
      {rows.map((row) => {
        const action = actions?.[row.key];
        const content = (
          <>
            <View style={styles.top}>
              <Text variant="headline" style={styles.label}>
                {row.label}
              </Text>
              <View style={styles.value}>
                <AmountText paise={row.paise} variant="amountM" />
                {action ? <Icon name="chevron_right" size={16} color="text.3" /> : null}
              </View>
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
                testID="plan-bar-fill"
              />
            </View>
          </>
        );
        return action ? (
          <Pressable
            key={row.key}
            accessibilityRole="button"
            accessibilityLabel={row.a11y}
            accessibilityHint={action.hint}
            onPress={action.onPress}
            style={[styles.row, styles.target]}
            testID={`plan-${row.key}`}
          >
            {content}
          </Pressable>
        ) : (
          <View
            key={row.key}
            accessible
            accessibilityLabel={row.a11y}
            style={styles.row}
            testID={`plan-${row.key}`}
          >
            {content}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: 16 },
  row: { gap: 8 },
  target: { minHeight: 48, justifyContent: 'center' },
  top: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 },
  label: { flexShrink: 1 },
  value: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  track: { height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radii.pill, transformOrigin: 'left' },
});
