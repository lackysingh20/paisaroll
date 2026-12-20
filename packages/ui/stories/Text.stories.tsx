import type { TypeStyleName } from '@paisaroll/design-tokens';

import { Text } from '../src';
import type { Story, StoryMeta } from './csf';

const VARIANTS: TypeStyleName[] = [
  'display',
  'title1',
  'title2',
  'title3',
  'headline',
  'body',
  'callout',
  'subhead',
  'footnote',
  'caption',
];

export default { title: 'Components/Text', component: Text } satisfies StoryMeta;

export const Scale: Story = {
  render: () => (
    <>
      {VARIANTS.map((v) => (
        <Text key={v} variant={v}>
          {v}: Paisa roll karo
        </Text>
      ))}
    </>
  ),
};
export const Colours: Story = {
  render: () => (
    <>
      <Text>ink</Text>
      <Text color="text.2">text.2</Text>
      <Text color="primary">primary</Text>
      <Text color="success">success</Text>
      <Text color="error">error</Text>
    </>
  ),
};
