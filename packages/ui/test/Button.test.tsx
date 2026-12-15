import { colors } from '@paisaroll/design-tokens';
import { screen, userEvent } from '@testing-library/react-native';

import { Button } from '../src';
import { mockReduceMotion, renderThemed } from './utils';

describe('Button', () => {
  beforeEach(() => mockReduceMotion(false));
  afterEach(() => jest.restoreAllMocks());

  it('is a button named by its label, and presses', async () => {
    const onPress = jest.fn();
    await renderThemed(<Button label="Save my plan" onPress={onPress} />);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Save my plan' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is at least 48 tall and a pill', async () => {
    await renderThemed(<Button label="Next" />);
    expect(screen.getByRole('button')).toHaveStyle({ minHeight: 48, borderRadius: 999 });
  });

  it.each([
    ['primary', { backgroundColor: colors.light.primary }, colors.light.onPrimary],
    ['secondary', { borderColor: colors.light['border.control'] }, colors.light.ink],
    ['text', {}, colors.light.primary],
  ] as const)('%s style uses its tokens', async (variant, container, label) => {
    await renderThemed(<Button label="Go" variant={variant} />);
    expect(screen.getByRole('button')).toHaveStyle(container);
    expect(screen.getByText('Go')).toHaveStyle({ color: label });
  });

  it('uses the dark primary in dark mode', async () => {
    await renderThemed(<Button label="Go" />, 'dark');
    expect(screen.getByRole('button')).toHaveStyle({ backgroundColor: colors.dark.primary });
    expect(screen.getByText('Go')).toHaveStyle({ color: colors.dark.onPrimary });
  });

  it('when disabled: 0.38 opacity, exposed as disabled, and does nothing', async () => {
    const onPress = jest.fn();
    await renderThemed(<Button label="Next" disabled onPress={onPress} />);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
    expect(button).toHaveStyle({ opacity: 0.38 });
    await userEvent.setup().press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it.each(['light', 'dark'] as const)(
    'destructive (filled) uses error with the onError label, pressed error.strong, in %s',
    async (scheme) => {
      const c = colors[scheme];
      await renderThemed(<Button label="Delete goal" variant="destructive" />, scheme);
      expect(screen.getByRole('button')).toHaveStyle({ backgroundColor: c.error });
      expect(screen.getByText('Delete goal')).toHaveStyle({ color: c.onError });
      await renderThemed(<Button label="Delete" variant="destructive" testOnly_pressed />, scheme);
      expect(screen.getByRole('button', { name: 'Delete' })).toHaveStyle({
        backgroundColor: c['error.strong'],
      });
    },
  );

  it('destructive text is an error-coloured label with no fill', async () => {
    await renderThemed(<Button label="Delete my account" variant="destructiveText" />);
    expect(screen.getByText('Delete my account')).toHaveStyle({ color: colors.light.error });
    expect(screen.getByRole('button')).not.toHaveStyle({ backgroundColor: colors.light.error });
  });
});
