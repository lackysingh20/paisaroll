import { colors } from '@paisaroll/design-tokens';
import { screen, userEvent } from '@testing-library/react-native';
import { useState } from 'react';

import { AmountInput, type AmountInputProps } from '../src';
import { renderThemed } from './utils';

const a11yLabel = (label: string, words: string) => `${label}, ${words}`;

function Field(
  props: Partial<AmountInputProps> & { initial?: number | null; spy?: (p: number | null) => void },
) {
  const { initial = null, spy, ...rest } = props;
  const [value, setValue] = useState<number | null>(initial);
  return (
    <AmountInput
      label="Amount"
      value={value}
      onChange={(p) => {
        setValue(p);
        spy?.(p);
      }}
      a11yLabel={a11yLabel}
      testID="amount"
      {...rest}
    />
  );
}

describe('AmountInput (keypad)', () => {
  it('compact: the box alone; the label and the error are spoken, not drawn', async () => {
    await renderThemed(<Field compact error="Enter an amount" />);
    const input = screen.getByLabelText('Amount');
    expect(screen.queryByText('Amount')).toBeNull();
    expect(screen.queryByText('Enter an amount')).toBeNull();
    expect(input).toHaveProp('accessibilityHint', 'Enter an amount');
    expect(input).toHaveDisplayValue('');
    await userEvent.setup().type(input, '250');
    expect(screen.getByLabelText('Amount, two hundred fifty rupees')).toBeOnTheScreen();
  });

  it('starts empty, formats typed rupees with Indian grouping and reports paise', async () => {
    await renderThemed(<Field helper="What you spent" />);
    const input = screen.getByTestId('amount');
    expect(input).toHaveDisplayValue('');
    expect(input).toHaveProp('keyboardType', 'number-pad');
    expect(screen.getByText('What you spent')).toBeOnTheScreen();
    await userEvent.setup().type(input, '100000');
    expect(input).toHaveDisplayValue('1,00,000');
    expect(screen.getByLabelText('Amount, one lakh rupees')).toBeOnTheScreen();
  });

  it('keeps digits only, caps the amount at 8 digits and clears to null', async () => {
    const onChange = jest.fn();
    await renderThemed(<Field spy={onChange} />);
    const input = screen.getByTestId('amount');
    await userEvent.setup().type(input, '2a5');
    expect(onChange).toHaveBeenLastCalledWith(2500);
    await userEvent.setup().clear(input);
    await userEvent.setup().type(input, '123456789');
    expect(onChange).toHaveBeenLastCalledWith(12345678 * 100);
    await userEvent.setup().clear(input);
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('shows an error in place of the helper, with an error border', async () => {
    await renderThemed(<Field helper="Help" error="Enter an amount" />);
    expect(screen.getByText('Enter an amount')).toBeOnTheScreen();
    expect(screen.queryByText('Help')).toBeNull();
    expect(screen.getByTestId('amount')).toHaveProp('aria-invalid', true);
    expect(screen.getByTestId('amount-box')).toHaveStyle({
      borderColor: colors.light.error,
      borderWidth: 2,
    });
  });

  it('shows a value it was given', async () => {
    await renderThemed(<Field initial={25000} />, 'dark');
    expect(screen.getByTestId('amount')).toHaveDisplayValue('250');
    expect(screen.getByTestId('amount-box')).toHaveStyle({
      backgroundColor: colors.dark['surface.cool'],
    });
  });
});
