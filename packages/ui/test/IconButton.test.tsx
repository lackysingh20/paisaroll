import { colors } from '@paisaroll/design-tokens';
import { screen, userEvent } from '@testing-library/react-native';

import { IconButton, type IconName } from '../src';
import { iconGlyphs } from '../src/iconGlyphs';
import { mockReduceMotion, renderThemed } from './utils';

const BACK = 'arrow_back';
const glyph = (name: IconName) => String.fromCodePoint(iconGlyphs[name]);

describe('IconButton', () => {
  beforeEach(() => mockReduceMotion(false));
  afterEach(() => jest.restoreAllMocks());

  it('is a 48 × 48 button named by its label, and presses', async () => {
    const onPress = jest.fn();
    await renderThemed(<IconButton icon={BACK} label="Back" onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Back' });
    expect(button).toHaveStyle({ width: 48, height: 48 });
    await userEvent.setup().press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it.each(['light', 'dark'] as const)(
    'tonal: a tint circle, pressed tint.pressed, ink icon (%s)',
    async (scheme) => {
      const c = colors[scheme];
      await renderThemed(<IconButton icon={BACK} label="Back" variant="tonal" />, scheme);
      expect(screen.getByTestId('icon-button-circle')).toHaveStyle({
        width: 40,
        height: 40,
        backgroundColor: c.tint,
      });
      await renderThemed(
        <IconButton icon={BACK} label="Close" variant="tonal" testOnly_pressed />,
        scheme,
      );
      const circles = screen.getAllByTestId('icon-button-circle');
      expect(circles.at(-1)).toHaveStyle({ backgroundColor: c['tint.pressed'] });
    },
  );

  it('filled: primary circle with an onPrimary icon, pressed primary.pressed', async () => {
    await renderThemed(<IconButton icon="add" label="Add a spend" variant="filled" />);
    expect(screen.getByTestId('icon-button-circle')).toHaveStyle({
      backgroundColor: colors.light.primary,
    });
    const icon = screen.getByTestId('icon-button-icon', { includeHiddenElements: true });
    expect(icon).toHaveTextContent(glyph('add'));
    expect(icon).toHaveStyle({ color: colors.light.onPrimary });
    await renderThemed(<IconButton icon="add" label="Add" variant="filled" testOnly_pressed />);
    expect(screen.getAllByTestId('icon-button-circle').at(-1)).toHaveStyle({
      backgroundColor: colors.light['primary.pressed'],
    });
  });

  it('standard: no fill at rest, tint when pressed', async () => {
    await renderThemed(<IconButton icon={BACK} label="Back" />);
    expect(screen.getByTestId('icon-button-circle')).not.toHaveStyle({
      backgroundColor: colors.light.tint,
    });
    const icon = screen.getByTestId('icon-button-icon', { includeHiddenElements: true });
    expect(icon).toHaveTextContent(glyph(BACK));
    expect(icon).toHaveStyle({ color: colors.light.ink });
    await renderThemed(<IconButton icon={BACK} label="Close" testOnly_pressed />);
    expect(screen.getAllByTestId('icon-button-circle').at(-1)).toHaveStyle({
      backgroundColor: colors.light.tint,
    });
  });

  it('when disabled: 0.38 opacity, exposed as disabled, and does nothing', async () => {
    const onPress = jest.fn();
    await renderThemed(<IconButton icon={BACK} label="Back" disabled onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Back' });
    expect(button).toBeDisabled();
    expect(button).toHaveStyle({ opacity: 0.38 });
    await userEvent.setup().press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});
