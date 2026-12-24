import { Pressable as RNPressable, type PressableProps } from 'react-native';

import { useOpener } from './returnFocus';
import { useFocusRing } from './useFocusRing';

/** React Native's `Pressable` with the focus ring (accessibility.md 2.4.7). Use it for every row and tile. */
export function Pressable({ style, onPress, onFocus, onBlur, ...rest }: PressableProps) {
  const { focus, ring } = useFocusRing();
  const opener = useOpener(onPress);
  return (
    <RNPressable
      {...rest}
      {...opener.props}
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
