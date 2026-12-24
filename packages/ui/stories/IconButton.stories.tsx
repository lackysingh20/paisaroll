import { IconButton } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

export default { title: 'Components/IconButton', component: IconButton } satisfies StoryMeta;

export const Variants: Story = {
  render: () => (
    <>
      <IconButton icon="close" label="Close" onPress={noop} />
      <IconButton icon="mic" label="Speak a spend" variant="tonal" onPress={noop} />
      <IconButton icon="add" label="Add" variant="filled" onPress={noop} />
      <IconButton icon="add" label="Add" variant="filled" disabled onPress={noop} />
    </>
  ),
};
export const Pressed: Story = {
  render: () => (
    <>
      <IconButton icon="close" label="Close" onPress={noop} testOnly_pressed />
      <IconButton
        icon="mic"
        label="Speak a spend"
        variant="tonal"
        onPress={noop}
        testOnly_pressed
      />
      <IconButton icon="add" label="Add" variant="filled" onPress={noop} testOnly_pressed />
    </>
  ),
};
export const Disabled: Story = {
  render: () => (
    <>
      <IconButton icon="close" label="Close" disabled onPress={noop} />
      <IconButton icon="mic" label="Speak a spend" variant="tonal" disabled onPress={noop} />
      <IconButton icon="add" label="Add" variant="filled" disabled onPress={noop} />
    </>
  ),
};
