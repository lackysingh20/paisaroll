import { colors } from '@paisaroll/design-tokens';
import { fireEvent, screen } from '@testing-library/react-native';

import { EmiAmountInput, type EmiAmountInputProps } from '../src';
import { mockReduceMotion, renderThemed } from './utils';

const base: EmiAmountInputProps = {
  label: 'Interest rate',
  suffix: '%',
  text: '10.5',
  onChangeText: jest.fn(),
  keyboardType: 'decimal-pad',
  boxA11y: 'Interest rate, ten point five percent',
  steps: 10,
  index: 3,
  onSlide: jest.fn(),
  sliderA11y: 'Interest rate slider',
  valueText: 'ten point five percent',
  minLabel: '6%',
  maxLabel: '24%',
  rangeA11y: 'From 6 to 24 percent',
  error: 'Enter a rate from 6% to 24%',
  testID: 'rate',
};

describe('EmiAmountInput (EMI variant)', () => {
  beforeEach(() => mockReduceMotion(true));
  afterEach(() => jest.restoreAllMocks());

  it('prints the min and max under the track, read as one range', async () => {
    await renderThemed(<EmiAmountInput {...base} />);
    expect(screen.getByLabelText('From 6 to 24 percent')).toBeOnTheScreen();
    expect(screen.getByTestId('rate-box')).toHaveAccessibleName(
      'Interest rate, ten point five percent',
    );
    expect(screen.getByTestId('rate-slider')).toHaveProp('accessibilityRole', 'adjustable');
  });

  it('shows the error once the box is left, with an error border', async () => {
    await renderThemed(<EmiAmountInput {...base} />);
    expect(screen.queryByText(base.error!)).toBeNull();
    await fireEvent(screen.getByTestId('rate-box'), 'focus');
    await fireEvent(screen.getByTestId('rate-box'), 'blur');
    expect(screen.getByText(base.error!)).toBeOnTheScreen();
    expect(screen.getByTestId('rate-field')).toHaveStyle({
      borderColor: colors.light.error,
      borderWidth: 2,
    });
  });

  it('a slider move also counts as leaving the field', async () => {
    const onSlide = jest.fn();
    await renderThemed(<EmiAmountInput {...base} onSlide={onSlide} />, 'dark');
    await fireEvent(screen.getByTestId('rate-slider'), 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    });
    expect(onSlide).toHaveBeenCalledWith(4);
    expect(screen.getByText(base.error!)).toBeOnTheScreen();
  });
});
