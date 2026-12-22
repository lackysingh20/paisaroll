import { FieldErrorMessage, Text } from '../src';
import { type Story, type StoryMeta } from './csf';

export default { title: 'Components/FieldError', component: FieldErrorMessage } satisfies StoryMeta;

export const Message: Story = {
  render: () => (
    <FieldErrorMessage>
      <Text variant="footnote" color="error">
        Enter an amount
      </Text>
    </FieldErrorMessage>
  ),
};
