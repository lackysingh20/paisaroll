import { colors } from '@paisaroll/design-tokens';
import { fireEvent, screen } from '@testing-library/react-native';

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

  it('says when it is scrolled within a screenful of its end', async () => {
    const onNearEnd = jest.fn();
    await renderThemed(
      <Screen onNearEnd={onNearEnd}>
        <Text>List</Text>
      </Screen>,
    );
    const scrollTo = (y: number) =>
      fireEvent.scroll(screen.getByText('List'), {
        nativeEvent: {
          contentOffset: { x: 0, y },
          contentSize: { width: 400, height: 4000 },
          layoutMeasurement: { width: 400, height: 800 },
        },
      });
    await scrollTo(2400);
    expect(onNearEnd).not.toHaveBeenCalled();
    await scrollTo(2401);
    expect(onNearEnd).toHaveBeenCalledTimes(1);
  });

  // A collapsed group or a big phone can leave a page shorter than the screen: nothing scrolls then.
  it('says so too when what it shows, or the screen itself, changes size', async () => {
    const onNearEnd = jest.fn();
    await renderThemed(
      <Screen onNearEnd={onNearEnd}>
        <Text>List</Text>
      </Screen>,
    );
    const list = screen.getByText('List');
    await fireEvent(list, 'contentSizeChange', 400, 4000);
    expect(onNearEnd).not.toHaveBeenCalled();
    await fireEvent(list, 'layout', { nativeEvent: { layout: { width: 400, height: 800 } } });
    expect(onNearEnd).not.toHaveBeenCalled();
    await fireEvent(list, 'contentSizeChange', 400, 1599);
    expect(onNearEnd).toHaveBeenCalledTimes(1);
    await fireEvent(list, 'contentSizeChange', 400, 4000);
    expect(onNearEnd).toHaveBeenCalledTimes(1);
    await fireEvent(list, 'layout', { nativeEvent: { layout: { width: 400, height: 2400 } } });
    expect(onNearEnd).toHaveBeenCalledTimes(2);
  });
});
