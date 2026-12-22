/** Where the shared components show icons: chips, entry rows and empty states. */
import { colors, darkPalette } from '@paisaroll/design-tokens';
import { paise } from '@paisaroll/engine';
import { screen } from '@testing-library/react-native';

import { ChipGroup, EmptyState, EntryRow, StateIcon, type IconName } from '../src';
import { iconGlyphs } from '../src/iconGlyphs';
import { renderThemed } from './utils';

const HIDDEN = { includeHiddenElements: true };
const glyph = (name: IconName) => String.fromCodePoint(iconGlyphs[name]);

describe('icons in shared components', () => {
  it('a chip shows its icon at 20 in ink; when selected, a check replaces it (components.md §3)', async () => {
    await renderThemed(
      <ChipGroup
        label="Category"
        options={[
          { value: 'food', label: 'Food', icon: 'grocery' },
          { value: 'rent', label: 'Rent', icon: 'home' },
        ]}
        value="rent"
        onChange={jest.fn()}
      />,
    );
    expect(screen.getByText(glyph('grocery'), HIDDEN)).toHaveStyle({
      fontSize: 20,
      color: colors.light.ink,
    });
    expect(screen.queryByText(glyph('home'), HIDDEN)).toBeNull();
    expect(screen.getByText(glyph('check'), HIDDEN)).toHaveStyle({
      fontSize: 20,
      color: colors.light.onPrimary,
    });
    expect(screen.getByRole('radio', { name: 'Food' })).toBeOnTheScreen();
  });

  it('an entry row leads with an icon tile, only when it has an icon', async () => {
    const row = {
      title: 'Lunch',
      subtitle: 'Food · 1:15 pm',
      amount: paise(25000),
      direction: 'out' as const,
      accessibilityLabel: 'Lunch, Food',
    };
    await renderThemed(<EntryRow {...row} icon="grocery" />);
    expect(screen.getByText(glyph('grocery'), HIDDEN)).toHaveStyle({ color: colors.light.primary });
    await renderThemed(<EntryRow {...row} />);
    expect(screen.queryByText(glyph('grocery'), HIDDEN)).toBeNull();
  });

  it.each([
    ['light', colors.light.tint],
    ['dark', darkPalette['surface.raised']],
  ] as const)('an empty state shows a 48 icon in a circle (%s)', async (scheme, fill) => {
    await renderThemed(<EmptyState icon="flag" title="No goals yet" body="Soon." />, scheme);
    expect(screen.getByText(glyph('flag'), HIDDEN)).toHaveStyle({
      fontSize: 48,
      color: colors[scheme].primary,
    });
    expect(screen.getByTestId('state-icon', HIDDEN)).toHaveStyle({
      width: 80,
      height: 80,
      borderRadius: 40,
      backgroundColor: fill,
    });
  });

  it('StateIcon stands alone where a screen has no EmptyState', async () => {
    await renderThemed(<StateIcon name="cloud_off" />);
    expect(screen.getByText(glyph('cloud_off'), HIDDEN)).toHaveStyle({ fontSize: 48 });
  });
});
