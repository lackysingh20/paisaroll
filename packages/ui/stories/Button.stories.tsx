import { Button } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

export default { title: 'Components/Button', component: Button } satisfies StoryMeta;

export const Variants: Story = {
  render: () => (
    <>
      <Button label="Save my plan" onPress={noop} />
      <Button label="Edit" variant="secondary" onPress={noop} />
      <Button label="Do it later" variant="text" onPress={noop} />
      <Button label="Delete goal" variant="destructive" onPress={noop} />
      <Button label="Delete my account" variant="destructiveText" onPress={noop} />
    </>
  ),
};
export const Pressed: Story = {
  render: () => <Button label="Save my plan" onPress={noop} testOnly_pressed />,
};
export const Disabled: Story = { render: () => <Button label="Next" disabled onPress={noop} /> };
export const LongText: Story = {
  render: () => (
    <>
      <Button label="Keep Lifestyle within plan this cycle and add it to my goal" onPress={noop} />
      <Button
        label="Delete the spends and bills from this statement"
        variant="destructiveText"
        onPress={noop}
      />
    </>
  ),
};
