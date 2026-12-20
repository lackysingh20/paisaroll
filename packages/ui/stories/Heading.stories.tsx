import { Heading } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/Heading', component: Heading } satisfies StoryMeta;

export const Default: Story = { render: () => <Heading text="What's your monthly salary?" /> };
export const Title1: Story = { render: () => <Heading text="Your plan" variant="title1" /> };
