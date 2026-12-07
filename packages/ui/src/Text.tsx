import { typeScale, type ColorName, type TypeStyleName } from '@paisaroll/design-tokens';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { fontFor } from './fonts';
import { useTheme } from './theme';

export interface TextProps extends RNTextProps {
  /** A type-scale token. Defaults to `body`. */
  variant?: TypeStyleName;
  /** A colour token. Defaults to `ink`. */
  color?: ColorName;
}

/** Text on the type scale. Font scaling stays on (allowFontScaling is never turned off). */
export function Text({ variant = 'body', color = 'ink', style, ...rest }: TextProps) {
  const { colors } = useTheme();
  const t = typeScale[variant];
  return (
    <RNText
      {...rest}
      style={[
        {
          fontSize: t.fontSize,
          lineHeight: t.lineHeight,
          color: colors[color],
          ...fontFor(t.fontWeight),
        },
        t.tabularNums && { fontVariant: ['tabular-nums'] },
        style,
      ]}
    />
  );
}
