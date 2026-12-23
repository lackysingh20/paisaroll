import { useWindowDimensions } from 'react-native';

/** PROPOSED (P-Home's level card): from this text size on, what sits side by side is stacked. */
const LARGE_TEXT = 1.3;

/** Whether text is large enough for a row to stack (accessibility.md §7). Live. */
export function useLargeText(): boolean {
  return useWindowDimensions().fontScale >= LARGE_TEXT;
}
