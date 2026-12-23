import { typeScale, type ColorName, type TypeStyleName } from '@paisaroll/design-tokens';
import type { ReactNode } from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { fontFor } from './fonts';
import { spokenMoney } from './spokenMoney';
import { useTheme } from './theme';

export interface TextProps extends RNTextProps {
  /** A type-scale token. Defaults to `body`. */
  variant?: TypeStyleName;
  /** A colour token. Defaults to `ink`. */
  color?: ColorName;
}

/** The words of a plain text, or null when it has other elements inside. */
function plain(children: ReactNode): string | null {
  const parts = [children].flat();
  return parts.every((c) => typeof c === 'string' || typeof c === 'number') ? parts.join('') : null;
}

/**
 * Text on the type scale. Font scaling stays on (allowFontScaling is never turned off). An amount in
 * it is read as words unless it has a label of its own (accessibility.md §4).
 */
export function Text({ variant = 'body', color = 'ink', style, ...rest }: TextProps) {
  const { colors } = useTheme();
  const t = typeScale[variant];
  const text = plain(rest.children);
  const inWords = text?.includes('₹') ? spokenMoney(text) : text;
  return (
    <RNText
      {...rest}
      {...(inWords !== text && !rest.accessibilityLabel
        ? { accessibilityLabel: inWords ?? undefined }
        : null)}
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
