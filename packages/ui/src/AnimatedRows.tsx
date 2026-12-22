/**
 * A list's rows, keyed (motion-haptics.md §5): a row added while the list is up fades in and expands
 * over `short`; a removed one collapses in place, then goes. The rows it mounts with just appear, so
 * give the list a `key` that changes with its filter or range. Reduce Motion: both at once.
 */
import { Children, isValidElement, useState, type ReactElement, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { useMotionValue } from './useMotionValue';

export interface AnimatedRowsProps {
  /** Rows with keys. */
  children: ReactNode;
  /** Space between rows; part of each row's height, so it opens and closes with it. */
  gap?: number;
}

interface Row {
  key: string;
  node: ReactElement;
  entering: boolean;
  leaving: boolean;
}

/** The new rows, with each one that's gone kept after the row it followed. */
function merge(children: ReactNode, before: readonly Row[] | null): Row[] {
  const rows: Row[] = Children.toArray(children)
    .filter((c): c is ReactElement => isValidElement(c))
    .map((node) => {
      const key = String(node.key);
      const old = before?.find((r) => r.key === key);
      const entering = old ? old.entering : before !== null;
      return { key, node, entering, leaving: false };
    });
  before?.forEach((old, i) => {
    if (rows.some((r) => r.key === old.key)) return;
    const after = rows.findIndex((r) => r.key === before[i - 1]?.key);
    rows.splice(after + 1, 0, { ...old, leaving: true });
  });
  return rows;
}

export function AnimatedRows({ children, gap = 0 }: AnimatedRowsProps) {
  const [state, setState] = useState(() => ({ children, rows: merge(children, null) }));
  if (children !== state.children) setState({ children, rows: merge(children, state.rows) });
  const gone = (key: string) =>
    setState((s) => ({ ...s, rows: s.rows.filter((r) => r.key !== key || !r.leaving) }));
  return (
    <View style={{ marginBottom: -gap }}>
      {state.rows.map((row) => (
        <RowSlot key={row.key} row={row} gap={gap} onGone={() => gone(row.key)} />
      ))}
    </View>
  );
}

function RowSlot({ row, gap, onGone }: { row: Row; gap: number; onGone: () => void }) {
  const { leaving } = row;
  const [height, setHeight] = useState<number | null>(null);
  const [open, setOpen] = useState(!row.entering);
  const shown = useMotionValue(leaving ? 0 : 1, {
    from: row.entering ? 0 : 1,
    duration: 'short',
    easing: leaving ? 'emphasizedAccelerate' : 'emphasizedDecelerate',
    // Height is layout: allowed for a single row only (motion-haptics.md §11 rule 2).
    nativeDriver: false,
    onEnd: () => (leaving ? onGone() : setOpen(true)),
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
        {row.node}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({ moving: { overflow: 'hidden' } });
