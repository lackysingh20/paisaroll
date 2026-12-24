import { paise } from '@paisaroll/engine';

import { categoryIcons, EntryRow } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

export default { title: 'Components/EntryRow', component: EntryRow } satisfies StoryMeta;

export const Spend: Story = {
  render: () => (
    <EntryRow
      icon={categoryIcons.food}
      title="Lunch"
      subtitle="Food · 1:15 pm"
      amount={paise(25_000)}
      direction="out"
      accessibilityLabel="Lunch, Food, 1:15 pm, two hundred fifty rupees spent"
      onPress={noop}
    />
  ),
};
export const Income: Story = {
  render: () => (
    <EntryRow
      title="Salary"
      subtitle="Income · 9:00 am"
      amount={paise(50_00_000)}
      direction="in"
      accessibilityLabel="Salary, income, fifty thousand rupees received"
      onPress={noop}
    />
  ),
};
export const WaitingToSync: Story = {
  render: () => (
    <EntryRow
      title="Auto"
      subtitle="Travel · 6:40 pm"
      amount={paise(12_000)}
      direction="out"
      accessibilityLabel="Auto, Travel, 6:40 pm, one hundred twenty rupees spent. Waiting to sync"
      pendingLabel="Waiting to sync"
      onPress={noop}
    />
  ),
};
export const Rejected: Story = {
  render: () => (
    <EntryRow
      title="Groceries"
      subtitle="Food · 8:05 pm"
      amount={paise(1_80_000)}
      direction="out"
      accessibilityLabel="Groceries, Food, 8:05 pm, one thousand eight hundred rupees spent"
      rejected={{
        message: 'This date is in a closed month.',
        fixLabel: 'Fix',
        deleteLabel: 'Delete',
      }}
      onPress={noop}
      onDelete={noop}
    />
  ),
};
/**
 * A 40-character note and the longest amount that keeps to one line at iOS's largest text. From
 * ₹1,00,000 it breaks in two there: OQ-A.
 */
export const LongText: Story = {
  render: () => (
    <EntryRow
      icon={categoryIcons.food}
      title="Dinner with the whole family at Saravana"
      subtitle="Eating out · Wednesday 2 December, 11:30 pm"
      amount={paise(99_999_00)}
      direction="out"
      accessibilityLabel="Dinner with the whole family at Saravana, Eating out, ninety-nine thousand nine hundred ninety-nine rupees spent. Waiting to sync"
      pendingLabel="Waiting to sync"
      onPress={noop}
    />
  ),
};
