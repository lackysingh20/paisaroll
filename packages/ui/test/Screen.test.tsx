import { colors } from '@paisaroll/design-tokens';
import { screen } from '@testing-library/react-native';

import { Screen, Text } from '../src';
import { renderThemed } from './utils';

describe('Screen', () => {
  it('fills the theme background and scrolls by default', async () => {
    await renderThemed(
      <Screen testID="screen">
        <Text>Hello</Text>
      </Screen>,
      'dark',
    );
    expect(screen.getByTestId('screen')).toHaveStyle({ backgroundColor: colors.dark.bg });
    expect(screen.getByText('Hello')).toBeOnTheScreen();
  });

  it('can render without scrolling', async () => {
    await renderThemed(
      <Screen scroll={false} testID="screen">
        <Text>Static</Text>
      </Screen>,
    );
    expect(screen.getByText('Static')).toBeOnTheScreen();
  });
});
