/**
 * BarChart (components.md §18): a title, vertical bars with `sm` top corners, the value above each
 * bar, labels below, and the highest bar in `primary` with the word "Highest". Screen readers get
 * the title and a summary, then the bars as a list in reading order. Candidate for packages/ui.
 */
import { radii } from '@paisaroll/design-tokens';
import { Text, useTheme } from '@paisaroll/ui';
import { StyleSheet, View } from 'react-native';

export interface Bar {
  /** Under the bar, e.g. "Jul". */
  label: string;
  value: number;
  /** Above the bar, e.g. "₹32,000". */
  valueText: string;
  /** What a screen reader says for this bar. */
  a11y: string;
  /** Under the label, e.g. "Part month"; the highest bar shows the highest word instead. */
  note?: string;
}

const HEIGHT = 120;

export function BarChart(props: {
  title: string;
  /** Read after the title, e.g. "Highest in October: …". */
  summary: string;
  bars: readonly Bar[];
  highestWord: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const max = Math.max(1, ...props.bars.map((b) => b.value));
  const highest = props.bars.findIndex((b) => b.value === max);
  return (
    <View style={styles.root} testID={props.testID}>
      <Text variant="headline" accessibilityRole="header">
        {props.title}
      </Text>
      <Text variant="footnote" color="text.2">
        {props.summary}
      </Text>
      <View style={styles.bars} accessibilityRole="list">
        {props.bars.map((b, i) => (
          <View
            key={`${b.label}-${i}`}
            style={styles.column}
            accessible
            accessibilityLabel={b.a11y}
          >
            <Text variant="caption" numberOfLines={1}>
              {b.valueText}
            </Text>
            <View
              style={[
                styles.bar,
                {
                  height: Math.max(4, Math.round((b.value / max) * HEIGHT)),
                  backgroundColor: i === highest ? colors.primary : colors.tint,
                },
              ]}
            />
            <Text variant="caption" color="text.3" numberOfLines={1}>
              {b.label}
            </Text>
            <Text variant="caption" color={i === highest ? 'primary' : 'text.3'} numberOfLines={1}>
              {i === highest ? props.highestWord : (b.note ?? ' ')}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, minHeight: HEIGHT + 56 },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  bar: {
    alignSelf: 'stretch',
    borderTopLeftRadius: radii.sm,
    borderTopRightRadius: radii.sm,
  },
});
