/** Every amount is read as words, whatever text it is in (accessibility.md §4). */
import { screen } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import { AmountInput, StatusText, Text, TextField, showToast, spokenMoney } from '../src';
import { resetToastForTests } from '../src/Toast';
import { renderThemed } from './utils';

it.each([
  ['Added ₹1,500 to New phone', 'Added one thousand five hundred rupees to New phone'],
  [
    'Enter an amount from ₹5,000 to ₹5,00,000',
    'Enter an amount from five thousand rupees to five lakh rupees',
  ],
  ['Today’s balance −₹250', 'Today’s balance minus two hundred fifty rupees'],
  ['₹10K Saver', 'ten thousand rupees Saver'],
  ['₹1.2L', 'one lakh twenty thousand rupees'],
  ['Left: ₹40,909.', 'Left: forty thousand nine hundred nine rupees.'],
  ['₹ a day', '₹ a day'],
  ['12-day streak', '12-day streak'],
])('%s', (text, spoken) => {
  expect(spokenMoney(text)).toBe(spoken);
});

it('Text reads its amounts as words, and keeps a label it is given', async () => {
  await renderThemed(
    <>
      <Text testID="plain">Hello</Text>
      <Text testID="money">Save ₹{'500'} more</Text>
      <Text testID="own" accessibilityLabel="Half price">
        ₹500
      </Text>
    </>,
  );
  expect(screen.getByTestId('plain')).not.toHaveProp('accessibilityLabel');
  expect(screen.getByTestId('money')).toHaveProp(
    'accessibilityLabel',
    'Save five hundred rupees more',
  );
  expect(screen.getByTestId('own')).toHaveProp('accessibilityLabel', 'Half price');
});

describe('announced and hinted', () => {
  const os = Platform.OS;
  afterEach(() => {
    Platform.OS = os;
    resetToastForTests();
  });

  it('a status, a field error and its hint', async () => {
    Platform.OS = 'ios';
    const say = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockClear()
      .mockImplementation(() => undefined);
    await renderThemed(
      <>
        <StatusText text="Saved ₹250" />
        <TextField label="A" helper="Up to ₹500" testID="a" />
        <AmountInput
          label="B"
          value={null}
          onChange={jest.fn()}
          a11yLabel={(l) => l}
          error="Enter at least ₹500"
          testID="b"
        />
      </>,
    );
    expect(say.mock.calls.map(([m]) => m)).toEqual([
      'Saved two hundred fifty rupees',
      'Enter at least five hundred rupees',
    ]);
    expect(screen.getByTestId('a')).toHaveProp('accessibilityHint', 'Up to five hundred rupees');
    expect(screen.getByTestId('b')).toHaveProp(
      'accessibilityHint',
      'Enter at least five hundred rupees',
    );
  });

  it('a toast', () => {
    Platform.OS = 'ios';
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
    showToast('Saved ₹250');
    expect(say).toHaveBeenCalledWith('Saved two hundred fifty rupees');
  });
});

it('keeps the comma after an amount, which is a pause', () => {
  expect(spokenMoney('Salary ₹50,000, paid on day 1')).toBe(
    'Salary fifty thousand rupees, paid on day 1',
  );
});
