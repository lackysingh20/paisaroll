import { colors } from '@paisaroll/design-tokens';

import { navigationTheme } from './navigationTheme';

describe('navigationTheme', () => {
  it.each(['light', 'dark'] as const)('is built from %s tokens', (scheme) => {
    const theme = navigationTheme(scheme);
    expect(theme.dark).toBe(scheme === 'dark');
    expect(theme.colors).toEqual({
      primary: colors[scheme].primary,
      background: colors[scheme].bg,
      card: colors[scheme].bg,
      text: colors[scheme].ink,
      border: colors[scheme]['border.subtle'],
      notification: colors[scheme].error,
    });
  });

  it('uses Plus Jakarta Sans', () => {
    const { fonts } = navigationTheme('light');
    expect(fonts.regular.fontFamily).toMatch(/PlusJakartaSans/);
    expect(fonts.bold.fontWeight).toBe('700');
  });
});
