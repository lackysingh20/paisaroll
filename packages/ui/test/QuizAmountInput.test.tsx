import { colors } from '@paisaroll/design-tokens';
import { act, fireEvent, screen, userEvent } from '@testing-library/react-native';
import { useState } from 'react';

import { QuizAmountInput, type QuizAmountValue } from '../src';
import { mockReduceMotion, renderThemed } from './utils';

const strings = {
  notSure: 'Not sure',
  optional: '(optional)',
  amountA11y: (label: string, amount: string) => `${label}, ${amount}`,
  sliderA11y: (label: string) => `${label} slider`,
};
const scale = [0, 10_000, 20_000, 50_000];

function Harness(props: {
  initial?: QuizAmountValue;
  error?: string;
  onValue?: (v?: QuizAmountValue) => void;
}) {
  const [value, setValue] = useState<QuizAmountValue | undefined>(props.initial);
  return (
    <QuizAmountInput
      label="Salary"
      helper="What lands in your bank"
      value={value}
      onChange={(v) => {
        setValue(v);
        props.onValue?.(v);
      }}
      scale={scale}
      strings={strings}
      zeroChipLabel="Nothing yet"
      error={props.error}
      testID="salary"
    />
  );
}

describe('QuizAmountInput (quiz variant)', () => {
  beforeEach(() => {
    mockReduceMotion(true);
  });
  afterEach(() => jest.restoreAllMocks());

  it('starts empty: no amount, no thumb', async () => {
    await renderThemed(<Harness />);
    expect(screen.getByTestId('salary-box')).toHaveProp('value', '');
    expect(screen.queryByTestId('salary-slider-thumb')).toBeNull();
  });

  it('formats typed digits with Indian grouping and reads the amount in words', async () => {
    const onValue = jest.fn();
    await renderThemed(<Harness onValue={onValue} />);
    await act(async () => fireEvent.changeText(screen.getByTestId('salary-box'), '125000'));
    expect(onValue).toHaveBeenLastCalledWith({ kind: 'amount', paise: 12_500_000 });
    expect(screen.getByTestId('salary-box')).toHaveProp('value', '1,25,000');
    expect(screen.getByTestId('salary-box')).toHaveAccessibleName(
      'Salary, one lakh twenty-five thousand rupees',
    );
  });

  it('"Not sure" stores unknown, never ₹0, and dims the slider', async () => {
    const onValue = jest.fn();
    await renderThemed(
      <Harness onValue={onValue} initial={{ kind: 'amount', paise: 1_000_000 }} />,
    );
    await userEvent.setup().press(screen.getByRole('radio', { name: 'Not sure' }));
    expect(onValue).toHaveBeenLastCalledWith({ kind: 'unknown' });
    expect(screen.getByTestId('salary-box')).toHaveProp('value', '');
    expect(screen.getByTestId('salary-slider')).toHaveStyle({ opacity: 0.38 });
  });

  it('the zero chip records a confirmed ₹0', async () => {
    const onValue = jest.fn();
    await renderThemed(<Harness onValue={onValue} />);
    await userEvent.setup().press(screen.getByRole('radio', { name: 'Nothing yet' }));
    expect(onValue).toHaveBeenLastCalledWith({ kind: 'none' });
  });

  it('shows the error only once the box is left', async () => {
    await renderThemed(<Harness error="Enter at least ₹1,000" />);
    expect(screen.queryByText('Enter at least ₹1,000')).toBeNull();
    await fireEvent(screen.getByTestId('salary-box'), 'focus');
    await fireEvent(screen.getByTestId('salary-box'), 'blur');
    expect(screen.getByText('Enter at least ₹1,000')).toBeOnTheScreen();
  });

  it.each(['light', 'dark'] as const)('box fill in %s', async (scheme) => {
    await renderThemed(<Harness />, scheme);
    const c = colors[scheme];
    expect(screen.getByTestId('salary-field')).toHaveStyle({
      backgroundColor: scheme === 'dark' ? c['surface.cool'] : c.bg,
      borderColor: c['border.control'],
    });
  });
});
