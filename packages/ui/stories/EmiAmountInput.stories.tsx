import { EmiAmountInput } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

export default {
  title: 'Components/EmiAmountInput',
  component: EmiAmountInput,
} satisfies StoryMeta;

export const Default: Story = {
  render: () => (
    <EmiAmountInput
      label="Loan amount"
      prefix="₹"
      text="5,00,000"
      onChangeText={noop}
      keyboardType="number-pad"
      boxA11y="Loan amount, five lakh rupees"
      sliderA11y="Loan amount slider"
      rangeA11y="From one lakh to twenty lakh rupees"
      steps={11}
      index={4}
      onSlide={noop}
      valueText="five lakh rupees"
      minLabel="₹1L"
      maxLabel="₹20L"
      error={null}
      testID="emi-amount"
    />
  ),
};
export const WithError: Story = {
  render: () => (
    <EmiAmountInput
      label="Interest rate"
      suffix="%"
      text="60"
      onChangeText={noop}
      keyboardType="decimal-pad"
      boxA11y="Interest rate, sixty percent"
      sliderA11y="Interest rate slider"
      rangeA11y="From one to thirty-six percent"
      steps={11}
      index={10}
      onSlide={noop}
      valueText="sixty percent"
      minLabel="1%"
      maxLabel="36%"
      error="Enter a rate up to 36%"
      testID="emi-rate"
    />
  ),
};
export const LongText: Story = {
  render: () => (
    <EmiAmountInput
      label="How much do you want to borrow for your home, before any fees?"
      prefix="₹"
      text="99,99,99,999"
      onChangeText={noop}
      keyboardType="number-pad"
      boxA11y="Loan amount, ninety-nine crore rupees"
      sliderA11y="Loan amount slider"
      rangeA11y="From ten thousand to one hundred crore rupees"
      steps={11}
      index={10}
      onSlide={noop}
      valueText="ninety-nine crore rupees"
      minLabel="₹10,000"
      maxLabel="₹1,00,00,00,000"
      error="Enter an amount from ₹10,000 to ₹10,00,00,000, without the fees"
      testID="emi-long"
    />
  ),
};
