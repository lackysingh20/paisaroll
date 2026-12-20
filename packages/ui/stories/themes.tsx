/**
 * Draws a story in light and dark, each on its theme's `bg`, one above the other (components.md
 * rule 2). The app's Storybook preview uses it as the decorator for every story without a pinned
 * `parameters.scheme`.
 */
import { colors, type ColorScheme } from '@paisaroll/design-tokens';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text, ThemeProvider } from '../src';

const SCHEMES: ColorScheme[] = ['light', 'dark'];

/** One theme, filling its area with that theme's background. */
export function InTheme({ scheme, children }: { scheme: ColorScheme; children: ReactNode }) {
  return (
    <ThemeProvider scheme={scheme}>
      <View style={[styles.fill, { backgroundColor: colors[scheme].bg }]}>{children}</View>
    </ThemeProvider>
  );
}

export function BothThemes({ children }: { children: () => ReactNode }) {
  return (
    <View style={styles.fill}>
      {SCHEMES.map((scheme) => (
        <InTheme key={scheme} scheme={scheme}>
          <View style={styles.pad} testID={`story-${scheme}`}>
            <Text variant="caption" color="muted">
              {scheme === 'light' ? 'Light' : 'Dark'}
            </Text>
            {children()}
          </View>
        </InTheme>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1 },
  pad: { padding: 16, gap: 12 },
});
