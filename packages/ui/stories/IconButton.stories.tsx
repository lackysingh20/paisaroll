import { IconButton } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

export default { title: 'Components/IconButton', component: IconButton } satisfies StoryMeta;

export const Variants: Story = {
  render: () => (
    <>
      <IconButton icon={{ ios: 'xmark', android: 'close' }} label="Close" onPress={noop} />
      <IconButton
        icon={{ ios: 'mic', android: 'mic' }}
        label="Speak a spend"
        variant="tonal"
        onPress={noop}
      />
      <IconButton
        icon={{ ios: 'plus', android: 'add' }}
        label="Add"
        variant="filled"
        onPress={noop}
      />
      <IconButton
        icon={{ ios: 'plus', android: 'add' }}
        label="Add"
        variant="filled"
        disabled
        onPress={noop}
      />
    </>
  ),
};
