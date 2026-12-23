import { useWindowDimensions } from 'react-native';

/** PROPOSED (P-Home's level card): from this text size on, what sits side by side is stacked. */
const LARGE_TEXT = 1.3;

/** Whether text is large enough for a row to stack (accessibility.md §7). Live. */
export function useLargeText(): boolean {
  return useWindowDimensions().fontScale >= LARGE_TEXT;
}

const AS_IS = { row: undefined, main: { flex: 1 } } as const;
const UNDERNEATH = {
  row: { flexWrap: 'wrap' },
  main: { flexGrow: 1, flexShrink: 1, flexBasis: '60%' },
} as const;

/**
 * Styles for a row of words with something beside them: at large text, what no longer fits goes
 * underneath. `row` goes on the row and `main` on the words.
 */
export function useReflow() {
  return useLargeText() ? UNDERNEATH : AS_IS;
}
