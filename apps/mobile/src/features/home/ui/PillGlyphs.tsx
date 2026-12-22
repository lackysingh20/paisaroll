/**
 * PROPOSED: the small pictures in Home's coin and streak pills, drawn with plain Views in theme
 * colours until the real ones exist. Decorative: the pill's own label says the same.
 * - TODO(CoinGlyph): use Lane C's `CoinGlyph` (branch ws8/coin-badges-ladder) once it is merged.
 * - TODO(WS3): use Material Symbols `local_fire_department` and `ac_unit` once they are in the icon
 *   fonts (ADR 0311).
 */
import { useTheme } from '@paisaroll/ui';
import { StyleSheet, View } from 'react-native';

const HIDDEN = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;

/** A coin with speed lines (art-direction.md §4.3). Never ₹ or any other currency sign. */
export function CoinMark() {
  const { colors } = useTheme();
  const line = { backgroundColor: colors.onPrimary };
  return (
    <View
      {...HIDDEN}
      testID="coin-mark"
      style={[styles.box, styles.coin, { backgroundColor: colors.primary }]}
    >
      <View style={[styles.line, line, { width: 8 }]} />
      <View style={[styles.line, line, { width: 10 }]} />
      <View style={[styles.line, line, { width: 6 }]} />
    </View>
  );
}

/** Two drops, one inside the other, pointing up. */
export function Flame() {
  const { colors } = useTheme();
  return (
    <View {...HIDDEN} testID="streak-flame" style={styles.box}>
      <View style={[styles.flame, { backgroundColor: colors.primary }]} />
      <View style={[styles.flameCore, { backgroundColor: colors.tint }]} />
    </View>
  );
}

/** One per freeze held: three crossed bars. */
export function Snowflake() {
  const { colors } = useTheme();
  return (
    <View {...HIDDEN} testID="streak-freeze" style={[styles.box, styles.snow]}>
      {[0, 60, 120].map((deg) => (
        <View
          key={deg}
          style={[
            styles.arm,
            { backgroundColor: colors.primary, transform: [{ rotate: `${deg}deg` }] },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: 20, height: 20 },
  coin: { borderRadius: 10, alignItems: 'center', justifyContent: 'center', gap: 2 },
  line: { height: 2, borderRadius: 1 },
  flame: {
    position: 'absolute',
    left: 3,
    top: 5,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderTopLeftRadius: 1,
    transform: [{ rotate: '45deg' }],
  },
  flameCore: {
    position: 'absolute',
    left: 7,
    top: 11,
    width: 6,
    height: 6,
    borderRadius: 3,
    borderTopLeftRadius: 0,
    transform: [{ rotate: '45deg' }],
  },
  snow: { alignItems: 'center', justifyContent: 'center' },
  arm: { position: 'absolute', width: 2, height: 16, borderRadius: 1 },
});
