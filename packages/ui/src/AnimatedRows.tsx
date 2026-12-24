/**
 * A list's rows, keyed (motion-haptics.md §5): a row added while the list is up fades in and expands
 * over `short`; a removed one collapses in place, then goes. The rows it mounts with just appear, so
 * give the list a `key` that changes with its filter or range. Reduce Motion: both at once.
 */
import {
  Children,
  createContext,
  isValidElement,
  useContext,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Animated, FlatList, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useMotionValue } from './useMotionValue';
import { useNearEnd } from './useNearEnd';

export interface AnimatedRowsProps {
  /** Rows with keys. */
  children: ReactNode;
  /** Space between rows; part of each row's height, so it opens and closes with it. */
  gap?: number;
}

interface Row<T> {
  key: string;
  item: T;
  entering: boolean;
  leaving: boolean;
}

/** The new rows, with each one that's gone kept after the row it followed. */
function merge<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  before: readonly Row<T>[] | null,
): Row<T>[] {
  const known = new Map(before?.map((r) => [r.key, r]));
  const rows: Row<T>[] = items.map((item) => {
    const key = keyOf(item);
    const entering = known.get(key)?.entering ?? before !== null;
    return { key, item, entering, leaving: false };
  });
  const kept = new Set(rows.map((r) => r.key));
  before?.forEach((old, i) => {
    if (kept.has(old.key)) return;
    const after = rows.findIndex((r) => r.key === before[i - 1]?.key);
    rows.splice(after + 1, 0, { ...old, leaving: true });
  });
  return rows;
}

const elements = (children: ReactNode) =>
  Children.toArray(children).filter((c): c is ReactElement => isValidElement(c));
const keyOfElement = (node: ReactElement) => String(node.key);

export function AnimatedRows({ children, gap = 0 }: AnimatedRowsProps) {
  const [state, setState] = useState(() => ({
    children,
    rows: merge(elements(children), keyOfElement, null),
  }));
  if (children !== state.children)
    setState({ children, rows: merge(elements(children), keyOfElement, state.rows) });
  const gone = (key: string) =>
    setState((s) => ({ ...s, rows: s.rows.filter((r) => r.key !== key || !r.leaving) }));
  return (
    <View style={{ marginBottom: -gap }}>
      {state.rows.map((row) => (
        <RowSlot key={row.key} row={row} gap={gap} onGone={() => gone(row.key)}>
          {row.item}
        </RowSlot>
      ))}
    </View>
  );
}

export interface AnimatedListProps<T> {
  items: readonly T[];
  keyOf: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  /** Changes with the filter or range: a new list, whose rows just appear. */
  listKey: string;
  /** Scrolls with the rows, above them. */
  header: ReactElement;
  /** Scrolls with the rows, below them. */
  footer?: ReactElement;
  /** As on `Screen`, for lists that page. */
  onNearEnd?: () => void;
  /** The rows fade in over `short` when this turns false, as `Loaded` does with its content. */
  loading?: boolean;
  gap?: number;
  contentContainerStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

/** FlatList hands its props to the native scroller, so it gets components, not the elements themselves. */
const Header = createContext<ReactElement | null>(null);
const ListHeader = () => useContext(Header);
const Footer = createContext<ReactElement | null>(null);
const ListFooter = () => useContext(Footer);

/**
 * The same rows for a list of any length: a scroller of its own that only mounts those near the
 * screen. Use it in place of a scrolling `Screen` with `AnimatedRows` inside.
 */
export function AnimatedList<T>({
  items,
  keyOf,
  renderItem,
  listKey,
  header,
  footer,
  onNearEnd,
  loading = false,
  gap = 0,
  contentContainerStyle,
  testID,
}: AnimatedListProps<T>) {
  const [state, setState] = useState(() => ({
    items,
    listKey,
    loading,
    rows: merge(items, keyOf, null),
  }));
  if (items !== state.items || listKey !== state.listKey || loading !== state.loading)
    setState({
      items,
      listKey,
      loading,
      // The rows that end the loading are the first of their list too.
      rows: merge(items, keyOf, listKey === state.listKey && !state.loading ? state.rows : null),
    });
  const change = (key: string, to: (row: Row<T>) => Row<T>[]) =>
    setState((s) => ({ ...s, rows: s.rows.flatMap((r) => (r.key === key ? to(r) : [r])) }));
  const shown = useMotionValue(loading ? 0 : 1, { duration: 'short', easing: 'standard' });
  const nearEnd = useNearEnd(onNearEnd);
  return (
    <Header value={header}>
      <Footer value={footer ?? null}>
        <FlatList
          {...nearEnd}
          data={state.rows}
          keyExtractor={(row) => row.key}
          ListHeaderComponent={ListHeader}
          ListFooterComponent={footer && ListFooter}
          renderItem={({ item: row }) => (
            <RowSlot
              row={row}
              gap={gap}
              onGone={() => change(row.key, (r) => (r.leaving ? [] : [r]))}
              // It may be scrolled away and mounted again: it only expands in once.
              onOpen={() => change(row.key, (r) => [{ ...r, entering: false }])}
            >
              <Animated.View style={{ opacity: shown }}>{renderItem(row.item)}</Animated.View>
            </RowSlot>
          )}
          // About a screen of rows first, then up to three screens above and below.
          initialNumToRender={12}
          windowSize={7}
          contentContainerStyle={contentContainerStyle}
          // As in Screen.
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          testID={testID}
        />
      </Footer>
    </Header>
  );
}

interface RowSlotProps {
  row: Pick<Row<unknown>, 'entering' | 'leaving'>;
  gap: number;
  onGone: () => void;
  onOpen?: () => void;
  children: ReactNode;
}

function RowSlot({ row, gap, onGone, onOpen, children }: RowSlotProps) {
  const { leaving } = row;
  const [height, setHeight] = useState<number | null>(null);
  const [open, setOpen] = useState(!row.entering);
  const shown = useMotionValue(leaving ? 0 : 1, {
    from: row.entering ? 0 : 1,
    duration: 'short',
    easing: leaving ? 'emphasizedAccelerate' : 'emphasizedDecelerate',
    // Height is layout: allowed for a single row only (motion-haptics.md §11 rule 2).
    nativeDriver: false,
    onEnd: () => {
      if (leaving) return onGone();
      setOpen(true);
      onOpen?.();
    },
  });
  const moving = leaving || !open;
  return (
    <Animated.View
      pointerEvents={leaving ? 'none' : 'auto'}
      accessibilityElementsHidden={leaving}
      importantForAccessibility={leaving ? 'no-hide-descendants' : 'auto'}
      style={
        moving && [
          styles.moving,
          {
            opacity: shown,
            height: shown.interpolate({ inputRange: [0, 1], outputRange: [0, height ?? 0] }),
          },
        ]
      }
    >
      <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)} style={{ paddingBottom: gap }}>
        {children}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({ moving: { overflow: 'hidden' } });
