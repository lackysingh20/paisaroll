import { colors } from '@paisaroll/design-tokens';
import { screen } from '@testing-library/react-native';

import { Card, Text } from '../src';
import { renderThemed } from './utils';

describe('Card', () => {
  it('default: surface.cool with a shadow in light', async () => {
    await renderThemed(<Card testID="card" />);
    expect(screen.getByTestId('card')).toHaveStyle({
      backgroundColor: colors.light['surface.cool'],
      borderRadius: 24,
      padding: 16,
      boxShadow: '0px 1px 2px rgba(27, 22, 64, 0.06)',
    });
  });

  it('default in dark: lighter surface, no shadow', async () => {
    await renderThemed(<Card testID="card" />, 'dark');
    const card = screen.getByTestId('card');
    expect(card).toHaveStyle({ backgroundColor: colors.dark['surface.cool'] });
    expect(card).not.toHaveStyle({ boxShadow: '0px 1px 2px rgba(27, 22, 64, 0.06)' });
  });

  it('outlined and hero variants', async () => {
    await renderThemed(
      <>
        <Card testID="outlined" variant="outlined" />
        <Card testID="hero" variant="hero">
          <Text color="text.onInverse">Balance</Text>
        </Card>
      </>,
    );
    expect(screen.getByTestId('outlined')).toHaveStyle({
      backgroundColor: colors.light.bg,
      borderColor: colors.light['border.subtle'],
    });
    expect(screen.getByTestId('hero')).toHaveStyle({
      backgroundColor: colors.light['surface.inverse'],
      padding: 20,
    });
    expect(screen.getByText('Balance')).toBeOnTheScreen();
  });
});
