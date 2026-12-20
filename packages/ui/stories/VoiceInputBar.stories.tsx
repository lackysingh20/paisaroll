import { VoiceInputBar } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

export default { title: 'Components/VoiceInputBar', component: VoiceInputBar } satisfies StoryMeta;

export const Default: Story = {
  render: () => (
    <VoiceInputBar
      label="Add a spend"
      placeholder="Aaj 240 ka lunch"
      addLabel="Add"
      onSubmitText={noop}
      onAdd={noop}
    />
  ),
};
