import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, CoinGlyph, showToast, ToastHost } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/CoinGlyph', component: CoinGlyph } satisfies StoryMeta;

export const Sizes: Story = {
  render: () => (
    <View style={styles.row}>
      <CoinGlyph size={16} />
      <CoinGlyph size={24} />
      <CoinGlyph size={48} />
    </View>
  ),
};

function Example() {
  const [earned, setEarned] = useState(10);
  return (
    <View style={styles.frame}>
      <Button
        label="Earn coins"
        onPress={() => {
          showToast(`+${earned} coins`, undefined, <CoinGlyph size={24} shine />);
          setEarned((n) => n + 5);
        }}
      />
      <ToastHost />
    </View>
  );
}

export const EarnedOnAToast: Story = { render: () => <Example /> };

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  frame: { height: 160 },
});
