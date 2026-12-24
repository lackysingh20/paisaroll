/**
 * Heatmap (components.md §22), drawn with plain Views (react-native-svg isn't an app dependency):
 * Sun–Sat columns, day cells with the date inside, and patterns so colour is never the only cue:
 * no-spend = outline and a check; nothing logged = a dash; light = `tint` + a dot; medium =
 * `surface.lavender` + a bar; high = `primary` with an `onPrimary` date; today = 2 `ink` outline;
 * future = dashed outline. Cells are 44 with 4 gaps, so each target is 48. Candidate for packages/ui.
 */
import { radii } from '@paisaroll/design-tokens';
import { Text, useTheme, Pressable } from '@paisaroll/ui';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/core/api';

export type Band = components['schemas']['DayCell']['band'];

const CELL = 44;

export function Swatch({ band }: { band: Band }) {
  const { colors } = useTheme();
  const fill =
    band === 'light'
      ? colors.tint
      : band === 'medium'
        ? colors['surface.lavender']
        : band === 'dark'
          ? colors.primary
          : colors.bg;
  const border =
    band === 'no_spend' || band === 'future'
      ? { borderWidth: 1, borderColor: colors['border.control'] }
      : null;
  return (
    <View
      style={[styles.swatch, { backgroundColor: fill }, border, band === 'future' && styles.dashed]}
    >
      {band === 'light' ? (
        <View style={[styles.dot, { backgroundColor: colors['text.3'] }]} />
      ) : null}
      {band === 'medium' ? (
        <View style={[styles.hatch, { backgroundColor: colors['text.2'] }]} />
      ) : null}
      {band === 'no_spend' ? (
        <Text variant="caption" color="text.2">
          ✓
        </Text>
      ) : null}
      {band === 'nothing_logged' ? (
        <Text variant="caption" color="text.3">
          –
        </Text>
      ) : null}
    </View>
  );
}

export function HeatmapCell({
  day,
  band,
  today,
  a11y,
  onPress,
  testID,
}: {
  day: number;
  band: Band;
  today: boolean;
  a11y: string;
  onPress?: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  const fill =
    band === 'light'
      ? colors.tint
      : band === 'medium'
        ? colors['surface.lavender']
        : band === 'dark'
          ? colors.primary
          : colors.bg;
  const style = [
    styles.cell,
    { backgroundColor: fill },
    (band === 'no_spend' || band === 'future') && {
      borderWidth: 1,
      borderColor: colors['border.control'],
    },
    band === 'future' && styles.dashed,
    today && { borderWidth: 2, borderColor: colors.ink },
  ];
  const inner = (
    <>
      <Text variant="footnote" color={band === 'dark' ? 'onPrimary' : 'ink'}>
        {String(day)}
      </Text>
      {band === 'no_spend' ? (
        <Text variant="caption" color="text.2">
          ✓
        </Text>
      ) : band === 'nothing_logged' ? (
        <Text variant="caption" color="text.3">
          –
        </Text>
      ) : band === 'light' ? (
        <View style={[styles.dot, { backgroundColor: colors['text.3'] }]} />
      ) : band === 'medium' ? (
        <View style={[styles.hatch, { backgroundColor: colors['text.2'] }]} />
      ) : null}
    </>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      hitSlop={2}
      style={style}
      testID={testID}
    >
      {inner}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={a11y} style={style} testID={testID}>
      {inner}
    </View>
  );
}

export const heatmapCell = CELL;

const styles = StyleSheet.create({
  cell: {
    width: CELL,
    // Not a set height: the date and its mark grow with the phone's text (accessibility.md §7).
    minHeight: CELL,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    minWidth: 20,
    minHeight: 20,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashed: { borderStyle: 'dashed' },
  dot: { width: 4, height: 4, borderRadius: 2 },
  hatch: { width: 12, height: 2, transform: [{ rotate: '-45deg' }] },
});
