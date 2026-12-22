import { useState } from 'react';
import { View } from 'react-native';

import { Button, ProgressFill, useTheme } from '../src';
import { type Story, type StoryMeta } from './csf';

export default { title: 'Components/ProgressFill', component: ProgressFill } satisfies StoryMeta;

function Example() {
  const { colors } = useTheme();
  const [percent, setPercent] = useState(30);
  return (
    <View>
      <View style={{ height: 8, overflow: 'hidden', backgroundColor: colors.tint }}>
        <ProgressFill percent={percent} />
      </View>
      <Button label="Add money" onPress={() => setPercent((p) => Math.min(100, p + 20))} />
    </View>
  );
}

export const Growing: Story = { render: () => <Example /> };
