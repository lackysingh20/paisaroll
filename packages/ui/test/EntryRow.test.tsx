import { colors } from '@paisaroll/design-tokens';
import { paise } from '@paisaroll/engine';
import { screen, userEvent } from '@testing-library/react-native';

import { EntryRow } from '../src';
import { renderThemed } from './utils';

const BASE = {
  title: 'Lunch',
  subtitle: 'Food · 1:15 pm',
  amount: paise(25000),
  accessibilityLabel: 'Lunch, Food, 1:15 pm, two hundred fifty rupees spent',
  testID: 'entry-1',
};

describe('EntryRow (ListRow entry variant)', () => {
  it('reads as one element and opens on press', async () => {
    const onPress = jest.fn();
    await renderThemed(<EntryRow {...BASE} direction="out" onPress={onPress} />);
    const row = screen.getByRole('button', { name: BASE.accessibilityLabel });
    expect(screen.getByText('Lunch')).toBeOnTheScreen();
    expect(screen.getByText('Food · 1:15 pm')).toBeOnTheScreen();
    expect(screen.getByText('−')).toBeOnTheScreen();
    expect(screen.getByText('₹250')).toBeOnTheScreen();
    await userEvent.setup().press(row);
    expect(onPress).toHaveBeenCalled();
  });

  it('shows income with a plus in the success colour, read-only without onPress', async () => {
    await renderThemed(<EntryRow {...BASE} direction="in" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('+')).toHaveStyle({ color: colors.light.success });
    expect(screen.getByText('₹250')).toHaveStyle({ color: colors.light.success });
  });

  it('marks a pending row with its waiting label', async () => {
    await renderThemed(<EntryRow {...BASE} direction="out" pendingLabel="Waiting to sync" />);
    expect(screen.getByTestId('waiting-to-sync')).toBeOnTheScreen();
    expect(screen.getByText('Waiting to sync')).toBeOnTheScreen();
  });

  it('shows why a rejected row was refused, with Fix and Delete', async () => {
    const onPress = jest.fn();
    const onDelete = jest.fn();
    await renderThemed(
      <EntryRow
        {...BASE}
        direction="out"
        onPress={onPress}
        onDelete={onDelete}
        rejected={{ message: 'That month is closed.', fixLabel: 'Fix', deleteLabel: 'Delete' }}
      />,
      'dark',
    );
    expect(screen.getByText('That month is closed.')).toHaveStyle({ color: colors.dark.error });
    const user = userEvent.setup();
    await user.press(screen.getByRole('button', { name: 'Fix' }));
    await user.press(screen.getByRole('button', { name: 'Delete' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
