/**
 * BarChart (components.md §18): a title, vertical bars with `sm` top corners, the value above each
 * bar, labels below, and the highest bar in `primary` with the word "Highest". Screen readers get
 * the title and a summary, then the bars as a list in reading order. With `onSelect` each column is a
 * button and the selected bar is the `primary` one (interaction-pass.md IN2); columns that don't fit
 * at a width that keeps every amount whole scroll sideways, opening at the newest. Above 100% text all
 * columns grow with it and scroll, and so they do on a screen too narrow for the longest amount, so
 * nothing is cut (accessibility.md §7). Candidate for packages/ui.
 */
import { radii } from '@paisaroll/design-tokens';
import { Text, useTheme, Pressable } from '@paisaroll/ui';
import { useRef } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
} from 'react-native';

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
const GAP = 8;
/** The screen's side padding. */
const PAGE = 16;
/** About how wide an amount in `caption` is: its figures and its commas. */
const roomFor = (text: string) =>
  Math.ceil([...text].reduce((sum, c) => sum + (/[,.]/.test(c) ? 4 : 7.6), 0));

export function BarChart(props: {
  title: string;
  /** Read after the title, e.g. "Highest in October: …". */
  summary: string;
  /** The summary with its amount and month in full, for screen readers. */
  summaryA11y?: string;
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
  const { width, fontScale } = useWindowDimensions();
  /** What keeps the longest amount whole at 100% text, and whether the columns are narrower. */
  const whole = Math.max(...props.bars.map((b) => roomFor(b.valueText)));
  const tight = !props.onSelect && props.bars.length * (whole + GAP) - GAP > width - 2 * PAGE;
  const grown = fontScale > 1 || tight;
  const lines = grown ? undefined : 1;
  // 72 fits "Part month" on one line, which keeps the bars level.
  const wide = grown && { minWidth: fontScale > 1 ? 72 * fontScale : whole };
  const scroll = useRef<ScrollViewInstance>(null);
  const { onSelect } = props;
  const max = Math.max(1, ...props.bars.map((b) => b.value));
  const highest = props.bars.findIndex((b) => b.value === max);
  const strong = onSelect ? props.selected : highest;
  const column = (b: Bar, i: number) => (
    <>
      <Text variant="caption" numberOfLines={lines}>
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
      <Text variant="caption" color="text.3" numberOfLines={lines}>
        {b.label}
      </Text>
      <Text variant="caption" color={i === highest ? 'primary' : 'text.3'} numberOfLines={lines}>
        {i === highest ? props.highestWord : (b.note ?? ' ')}
      </Text>
    </>
  );
  const still = (
    <View style={[styles.bars, grown && styles.grown]} accessibilityRole="list">
      {props.bars.map((b, i) => (
        <View
          key={`${b.label}-${i}`}
          style={[styles.column, wide]}
          accessible
          accessibilityLabel={b.a11y}
        >
          {column(b, i)}
        </View>
      ))}
    </View>
  );
  return (
    <View style={styles.root} testID={props.testID}>
      <Text variant="headline" accessibilityRole="header">
        {props.title}
      </Text>
      <Text variant="footnote" color="text.2" accessibilityLabel={props.summaryA11y}>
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
              style={[styles.target, wide]}
              testID={props.testID ? `${props.testID}-bar-${i}` : undefined}
            >
              {column(b, i)}
            </Pressable>
          ))}
        </ScrollView>
      ) : grown ? (
        <ScrollView horizontal contentContainerStyle={styles.fill}>
          {still}
        </ScrollView>
      ) : (
        still
      )}
      {props.children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: GAP, minHeight: HEIGHT + 56 },
  grown: { flexGrow: 1 },
  fill: { flexGrow: 1 },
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
