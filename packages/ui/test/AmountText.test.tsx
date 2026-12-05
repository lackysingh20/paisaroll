import { paise } from '@paisaroll/engine';
import { screen } from '@testing-library/react-native';

import { AmountText } from '../src';
import { renderThemed } from './utils';

describe('AmountText', () => {
  it('shows rounded rupees with Indian grouping, via the engine formatter', async () => {
    await renderThemed(<AmountText paise={paise(1_00_000_00)} />);
    expect(screen.getByText('₹1,00,000')).toBeOnTheScreen();
  });

  it('is read aloud in words', async () => {
    await renderThemed(<AmountText paise={paise(1_20_500_00)} />);
    expect(screen.getByText('₹1,20,500')).toHaveAccessibleName(
      'one lakh twenty thousand five hundred rupees',
    );
  });

  it('always uses tabular figures and an amount style', async () => {
    await renderThemed(<AmountText paise={paise(24_000)} variant="amountXL" />);
    expect(screen.getByText('₹240')).toHaveStyle({
      fontVariant: ['tabular-nums'],
      fontSize: 40,
      lineHeight: 48,
    });
  });

  it('never truncates', async () => {
    await renderThemed(<AmountText paise={paise(12_34_56_789_00)} />);
    expect(screen.getByText('₹12,34,56,789')).not.toHaveProp('numberOfLines');
  });
});
