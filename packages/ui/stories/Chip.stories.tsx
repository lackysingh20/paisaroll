import { ChipGroup } from '../src';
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
export const Disabled: Story = {
  render: () => (
    <ChipGroup label="Where do you live?" options={OPTIONS} value="own" disabled onChange={noop} />
  ),
};
