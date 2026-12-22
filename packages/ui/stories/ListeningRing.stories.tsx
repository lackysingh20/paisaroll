import { IconButton, ListeningRing } from '../src';
import { type Story, type StoryMeta } from './csf';

export default { title: 'Components/ListeningRing', component: ListeningRing } satisfies StoryMeta;

export const Listening: Story = {
  render: () => (
    <ListeningRing listening>
      <IconButton icon="mic" label="Stop" variant="filled" />
    </ListeningRing>
  ),
};
export const Idle: Story = {
  render: () => (
    <ListeningRing listening={false}>
      <IconButton icon="mic" label="Speak" variant="filled" />
    </ListeningRing>
  ),
};
