import { categoryIcons, ChipGroup } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

const OPTIONS = [
  { value: 'rent', label: 'Rent' },
  { value: 'family', label: 'With family' },
  { value: 'own', label: 'Own home' },
] as const;

export default { title: 'Components/ChipGroup', component: ChipGroup } satisfies StoryMeta;

export const NoneSelected: Story = {
  render: () => (
    <ChipGroup label="Where do you live?" options={OPTIONS} value={null} onChange={noop} />
  ),
};
export const Selected: Story = {
  render: () => (
    <ChipGroup label="Where do you live?" options={OPTIONS} value="rent" onChange={noop} />
  ),
};
export const Categories: Story = {
  render: () => (
    <ChipGroup
      label="Category"
      options={[
        { value: 'food', label: 'Food', icon: categoryIcons.food },
        { value: 'travel', label: 'Travel', icon: categoryIcons.travel },
      ]}
      value="food"
      onChange={noop}
    />
  ),
};
export const Disabled: Story = {
  render: () => (
    <ChipGroup label="Where do you live?" options={OPTIONS} value="own" disabled onChange={noop} />
  ),
};
export const LongText: Story = {
  render: () => (
    <ChipGroup
      label="Term life insurance"
      options={[
        { value: 'yes', label: 'Yes' },
        { value: 'na', label: 'No one depends on my income' },
        { value: 'long', label: 'I have cover through my employer, and my family has its own' },
      ]}
      value="long"
      onChange={noop}
    />
  ),
};
