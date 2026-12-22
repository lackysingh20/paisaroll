/**
 * The coin beside a coin balance or amount (direction-ac.md §2 rule 6, §3.6): a flat violet disc with
 * a leaf. Nothing is written on it, least of all ₹: coins aren't money (BRD §13.1).
 * Always decorative: the words beside it say "coins".
 */
import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { useTheme } from './theme';

/** Material Symbols Rounded `eco`, filled, from the commit ADR 0311 names. */
const LEAF =
  'M450-80q-33 0-66.5-7.5T315-109q12-121 70-226t149-185q-110 56-190.5 148T231-162q-4-3-7.5-6.5L216-176q-47-47-71.5-105T120-402q0-68 27-130t75-110q70-70 173.5-98T675-760q26 1 48 11.5t39 27.5q17 17 27 39.5t12 48.5q6 180-21 281t-96 170q-49 49-109.5 75.5T450-80Z';

export interface CoinGlyphProps {
  size: 16 | 20 | 24 | 48;
  testID?: string;
}

export function CoinGlyph({ size, testID = 'coin-glyph' }: CoinGlyphProps) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
      testID={testID}
    >
      <Svg width={size} height={size} viewBox="0 -960 960 960">
        <Defs>
          <LinearGradient id="coin" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors['primary.light']} />
            <Stop offset="1" stopColor={colors.primary} />
          </LinearGradient>
        </Defs>
        <Circle cx={480} cy={-480} r={480} fill="url(#coin)" />
        {/* PROPOSED: in dark the violet is a pale lavender, so the leaf is `onPrimary`, not white. */}
        <Path d={LEAF} fill={colors.onPrimary} transform="translate(210 -232) scale(0.59)" />
      </Svg>
    </View>
  );
}
