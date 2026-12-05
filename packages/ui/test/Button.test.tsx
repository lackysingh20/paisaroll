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
});
