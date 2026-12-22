import { screen, userEvent } from '@testing-library/react-native';

import { ActionChip } from '../src';
import { renderThemed } from './utils';

describe('ActionChip', () => {
  it('is a button that runs its action on every tap', async () => {
    const onPress = jest.fn();
    await renderThemed(<ActionChip label="Lunch 250" onPress={onPress} testID="example" />);
    const chip = screen.getByRole('button', { name: 'Lunch 250' });
    await userEvent.press(chip);
    await userEvent.press(chip);
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('can be read out in words, and reaches a 48 target', async () => {
    await renderThemed(
      <ActionChip
        label="₹500"
        accessibilityLabel="Five hundred rupees"
        onPress={() => {}}
        testID="amount"
      />,
    );
    const chip = screen.getByTestId('amount');
    expect(chip).toHaveAccessibleName('Five hundred rupees');
    expect(chip).toHaveStyle({ minHeight: 40 });
    expect(chip).toHaveProp('hitSlop', { top: 4, bottom: 4 });
  });
});
