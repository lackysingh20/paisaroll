import { createContext, useContext, useState } from 'react';
import type { ViewStyle } from 'react-native';

import { useTheme } from './theme';

/** True inside a `surface.inverse` fill (a hero card, a toast), where `primary` is under 3:1. */
export const OnInverse = createContext(false);

/**
 * The ring a control shows while a keyboard or switch has focus on it (accessibility.md 2.4.7): 2 wide,
 * `primary` (`accent.onInverse` on `surface.inverse`), 2 outside. Put `focus` on the control and
 * `ring` last in its style. An outline takes no space, so nothing moves.
 */
export function useFocusRing(): {
  focus: { onFocus: () => void; onBlur: () => void };
  ring: ViewStyle | null;
} {
  const { colors } = useTheme();
  const color = useContext(OnInverse) ? 'accent.onInverse' : 'primary';
  const [on, setOn] = useState(false);
  return {
    focus: { onFocus: () => setOn(true), onBlur: () => setOn(false) },
    ring: on
      ? { outlineColor: colors[color], outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2 }
      : null,
  };
}
