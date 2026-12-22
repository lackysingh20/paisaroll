import { useState } from 'react';
import { View } from 'react-native';

import { Button, Crossfade, Text } from '../src';
import { type Story, type StoryMeta } from './csf';

export default { title: 'Components/Crossfade', component: Crossfade } satisfies StoryMeta;

function Example() {
  const [days, setDays] = useState(9);
  return (
    <View>
      <Crossfade value={days}>
        <Text variant="amountL">{`${days} days`}</Text>
      </Crossfade>
      <Button label="Next day" onPress={() => setDays((d) => d + 1)} />
    </View>
  );
}

export const Changing: Story = { render: () => <Example /> };
