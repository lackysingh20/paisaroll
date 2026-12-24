import { StyleSheet, View } from 'react-native';

import { Button, CoinGlyph, showToast, ToastHost } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/CoinGlyph', component: CoinGlyph } satisfies StoryMeta;

export const Sizes: Story = {
  render: () => (
    <View style={styles.row}>
      <CoinGlyph size={16} />
      <CoinGlyph size={20} />
      <CoinGlyph size={24} />
      <CoinGlyph size={48} />
    </View>
  ),
};

export const EarnedOnAToast: Story = {
  render: () => (
    <View style={styles.frame}>
      <Button
        label="Earn coins"
        onPress={() => showToast('+10 coins', undefined, <CoinGlyph size={24} />)}
      />
      <ToastHost />
    </View>
  ),
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  frame: { minHeight: 160 },
});
