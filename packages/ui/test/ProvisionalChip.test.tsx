import { colors } from '@paisaroll/design-tokens';
import { fireEvent, screen } from '@testing-library/react-native';

import { ProvisionalChip } from '../src';
import { renderThemed } from './utils';

describe('ProvisionalChip', () => {
  it.each(['light', 'dark'] as const)('an outlined label in %s', async (scheme) => {
    await renderThemed(<ProvisionalChip label="Provisional" testID="chip" />, scheme);
    const c = colors[scheme];
    expect(screen.getByTestId('chip')).toHaveStyle({
      borderColor: c['border.control'],
      borderWidth: 1,
    });
    expect(screen.getByText('Provisional')).toHaveStyle({ color: c['text.2'] });
  });

  it('with onPress: a button that says where it goes (J3 step 5)', async () => {
    const onPress = jest.fn();
    await renderThemed(
      <ProvisionalChip
        label="Provisional"
        hint="Add your Not sure answers"
        onPress={onPress}
        testID="chip"
      />,
      'light',
    );
    const chip = screen.getByRole('button', { name: 'Provisional' });
    expect(chip).toHaveProp('accessibilityHint', 'Add your Not sure answers');
    fireEvent.press(chip);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('without onPress: a label, not a button', async () => {
    await renderThemed(<ProvisionalChip label="Provisional" testID="chip" />, 'light');
    expect(screen.queryByRole('button')).toBeNull();
  });
});
