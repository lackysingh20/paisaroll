/**
 * A still piece of art, WebP or PNG, with a light and a dark version (art-direction.md §1). It keeps
 * its shape while it loads, then fades in over `short`; Reduce Motion: it is there at once.
 */
import { durations, type ColorScheme } from '@paisaroll/design-tokens';
import { Image, type ImageProps } from 'expo-image';
import type { DimensionValue } from 'react-native';

import { useTheme } from './theme';
import { useMotionSetting } from './useReduceMotion';

export interface ArtImageProps {
  /** Two `require`d files, or the same one twice when it works on both themes. */
  source: Record<ColorScheme, ImageProps['source']>;
  /** Width over height. */
  aspectRatio: number;
  width?: DimensionValue;
  /** Leave out when it is decorative: it is then hidden from screen readers. */
  accessibilityLabel?: string;
  testID?: string;
}

export function ArtImage({
  source,
  aspectRatio,
  width = '100%',
  accessibilityLabel,
  testID,
}: ArtImageProps) {
  const { scheme } = useTheme();
  const reduced = useMotionSetting();
  const a11y = accessibilityLabel
    ? ({ accessible: true, accessibilityRole: 'image', accessibilityLabel } as const)
    : ({
        accessible: false,
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
      } as const);
  return (
    <Image
      {...a11y}
      // The fade waits for the setting; it takes a moment to read.
      source={reduced === null ? null : source[scheme]}
      transition={reduced ? 0 : durations.short}
      contentFit="contain"
      style={{ width, aspectRatio }}
      testID={testID}
    />
  );
}
