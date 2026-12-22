/**
 * Material Symbols Rounded on both platforms (brand-and-tokens.md §7; conflict-log 93). The two
 * fonts are embedded by the app (app.json); ADR 0311 says how to add an icon.
 */
import type { ColorName } from '@paisaroll/design-tokens';
import { Text } from 'react-native';

import { iconGlyphs } from './iconGlyphs';
import { useTheme } from './theme';

export type IconName = keyof typeof iconGlyphs;

export interface IconProps {
  name: IconName;
  /** 24; 20 in dense rows; 16 inline with `footnote` text. 48 is for StateIcon and the badge sheet. */
  size?: 16 | 20 | 24 | 48;
  /** For a selected or active state. */
  filled?: boolean;
  /** A colour token. */
  color?: ColorName;
  /** Leave out when text beside the icon says the same: it is then hidden from screen readers. */
  accessibilityLabel?: string;
  testID?: string;
}

export function Icon({
  name,
  size = 24,
  filled = false,
  color = 'ink',
  accessibilityLabel,
  testID,
}: IconProps) {
  const { colors } = useTheme();
  const a11y = accessibilityLabel
    ? ({ accessible: true, accessibilityRole: 'image', accessibilityLabel } as const)
    : ({
        accessible: false,
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
      } as const);
  return (
    <Text
      {...a11y}
      testID={testID}
      // An icon keeps its size; the text beside it scales.
      allowFontScaling={false}
      style={{
        fontFamily: filled ? 'MaterialSymbolsRoundedFilled' : 'MaterialSymbolsRounded',
        fontSize: size,
        lineHeight: size,
        width: size,
        height: size,
        includeFontPadding: false,
        color: colors[color],
      }}
    >
      {String.fromCodePoint(iconGlyphs[name])}
    </Text>
  );
}
