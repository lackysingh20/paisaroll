import { Pressable as RNPressable, type PressableProps } from 'react-native';

import { useFocusRing } from './useFocusRing';

/** React Native's `Pressable` with the focus ring (accessibility.md 2.4.7). Use it for every row and tile. */
export function Pressable({ style, onFocus, onBlur, ...rest }: PressableProps) {
  const { focus, ring } = useFocusRing();
  return (
    <RNPressable
      {...rest}
      onFocus={(e) => {
        focus.onFocus();
        onFocus?.(e);
      }}
      onBlur={(e) => {
        focus.onBlur();
        onBlur?.(e);
      }}
      style={
        typeof style === 'function' ? (state) => [style(state), ring] : ring ? [style, ring] : style
      }
    />
  );
}
