import { useState } from 'react';
import { View } from 'react-native';

import { AnimatedRows, Button, Card, Text } from '../src';
import { type Story, type StoryMeta } from './csf';

export default { title: 'Components/AnimatedRows', component: AnimatedRows } satisfies StoryMeta;

function Example() {
  const [rows, setRows] = useState([1, 2, 3]);
  return (
    <View>
      <Button label="Add" onPress={() => setRows((r) => [Math.max(0, ...r) + 1, ...r])} />
      <Button label="Delete" variant="text" onPress={() => setRows((r) => r.slice(1))} />
      <AnimatedRows gap={8}>
        {rows.map((n) => (
          <Card key={n} variant="outlined">
            <Text>{`Row ${n}`}</Text>
          </Card>
        ))}
      </AnimatedRows>
    </View>
  );
}

export const AddAndDelete: Story = { render: () => <Example /> };
