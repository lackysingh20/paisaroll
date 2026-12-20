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

  it('lets taps reach buttons while the keyboard is open', async () => {
    const { toJSON } = await renderThemed(
      <Screen>
        <Text>Form</Text>
      </Screen>,
    );
    expect(JSON.stringify(toJSON())).toContain('"keyboardShouldPersistTaps":"handled"');
  });

  it('a drag closes the keyboard (the iOS number pad has no Done key; WS7 request 8)', async () => {
    const { toJSON } = await renderThemed(
      <Screen>
        <Text>Form</Text>
      </Screen>,
    );
    expect(JSON.stringify(toJSON())).toContain('"keyboardDismissMode":"on-drag"');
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
