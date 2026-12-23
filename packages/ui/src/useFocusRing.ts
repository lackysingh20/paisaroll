import { useState } from 'react';
import type { ViewStyle } from 'react-native';

import { useTheme } from './theme';

/**
 * The ring a control shows while a keyboard or switch has focus on it (accessibility.md 2.4.7): 2 wide,
 * `primary`, 2 outside. Put `focus` on the control and `ring` last in its style. An outline takes no
 * space, so nothing moves.
 */
export function useFocusRing(): {
  focus: { onFocus: () => void; onBlur: () => void };
  ring: ViewStyle | null;
} {
  const { colors } = useTheme();
  const [on, setOn] = useState(false);
  return {
    focus: { onFocus: () => setOn(true), onBlur: () => setOn(false) },
    ring: on
      ? { outlineColor: colors.primary, outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2 }
      : null,
  };
}
