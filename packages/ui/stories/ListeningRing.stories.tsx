import { IconButton, ListeningRing } from '../src';
import { type Story, type StoryMeta } from './csf';

export default { title: 'Components/ListeningRing', component: ListeningRing } satisfies StoryMeta;

const mic = { ios: 'mic.fill', android: 'mic', web: 'mic' } as const;

export const Listening: Story = {
  render: () => (
    <ListeningRing listening>
      <IconButton icon={mic} label="Stop" variant="filled" />
    </ListeningRing>
  ),
};
export const Idle: Story = {
  render: () => (
    <ListeningRing listening={false}>
      <IconButton icon={mic} label="Speak" variant="filled" />
    </ListeningRing>
  ),
};
