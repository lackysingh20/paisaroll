/**
 * BarChart (components.md §18): a title, vertical bars with `sm` top corners, the value above each
 * bar, labels below, and the highest bar in `primary` with the word "Highest". Screen readers get
 * the title and a summary, then the bars as a list in reading order. With `onSelect` each column is a
 * button and the selected bar is the `primary` one (interaction-pass.md IN2); columns that don't fit
 * at a width that keeps every amount whole scroll sideways, opening at the newest. Candidate for packages/ui.
 */
import { radii } from '@paisaroll/design-tokens';
import { Text, useTheme } from '@paisaroll/ui';
import { useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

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
  /** The selected bar's position; with `onSelect`. */
  selected?: number;
  onSelect?: (index: number) => void;
  testID?: string;
  /** Under the bars, e.g. the selected bar's full amount. */
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const scroll = useRef<ScrollViewInstance>(null);
  const { onSelect } = props;
  const max = Math.max(1, ...props.bars.map((b) => b.value));
  const highest = props.bars.findIndex((b) => b.value === max);
  const strong = onSelect ? props.selected : highest;
  const column = (b: Bar, i: number) => (
    <>
      <Text variant="caption" numberOfLines={1}>
        {b.valueText}
      </Text>
      <View
        style={[
          styles.bar,
          {
            height: Math.max(4, Math.round((b.value / max) * HEIGHT)),
            backgroundColor: i === strong ? colors.primary : colors.tint,
          },
        ]}
      />
      <Text variant="caption" color="text.3" numberOfLines={1}>
        {b.label}
      </Text>
      <Text variant="caption" color={i === highest ? 'primary' : 'text.3'} numberOfLines={1}>
        {i === highest ? props.highestWord : (b.note ?? ' ')}
      </Text>
    </>
  );
  return (
    <View style={styles.root} testID={props.testID}>
      <Text variant="headline" accessibilityRole="header">
        {props.title}
      </Text>
      <Text variant="footnote" color="text.2">
        {props.summary}
      </Text>
      {onSelect ? (
        <ScrollView
          horizontal
          ref={scroll}
          showsHorizontalScrollIndicator={false}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
          contentContainerStyle={styles.tappable}
        >
          {props.bars.map((b, i) => (
            <Pressable
              key={`${b.label}-${i}`}
              accessibilityRole="button"
              accessibilityLabel={b.a11y}
              accessibilityState={{ selected: i === props.selected }}
              onPress={() => onSelect(i)}
              style={styles.target}
              testID={props.testID ? `${props.testID}-bar-${i}` : undefined}
            >
              {column(b, i)}
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <View style={styles.bars} accessibilityRole="list">
          {props.bars.map((b, i) => (
            <View
              key={`${b.label}-${i}`}
              style={styles.column}
              accessible
              accessibilityLabel={b.a11y}
            >
              {column(b, i)}
            </View>
          ))}
        </View>
      )}
      {props.children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, minHeight: HEIGHT + 56 },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  tappable: { flexGrow: 1, alignItems: 'flex-end', minHeight: HEIGHT + 56 },
  // The whole column is the target, bar or not, so the gap is inside it. 60 fits "₹99,999" uncut.
  target: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 60,
    minHeight: HEIGHT + 56,
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 4,
  },
  bar: {
    alignSelf: 'stretch',
    borderTopLeftRadius: radii.sm,
    borderTopRightRadius: radii.sm,
  },
});
