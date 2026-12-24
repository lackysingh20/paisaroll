import { StyleSheet, View } from 'react-native';

import { ActionChip } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

export default { title: 'Components/ActionChip', component: ActionChip } satisfies StoryMeta;

export const Examples: Story = {
  render: () => (
    <View style={styles.row}>
      <ActionChip label="Lunch 250" onPress={noop} />
      <ActionChip label="Auto 80, chai 20" onPress={noop} />
    </View>
  ),
};
export const Amount: Story = {
  render: () => (
    <ActionChip
      label="This month’s ₹734"
      accessibilityLabel="This month’s seven hundred thirty four rupees"
      onPress={noop}
    />
  ),
};
export const LongText: Story = {
  render: () => (
    <ActionChip label="Aaj 240 ka lunch, auto 80 and chai 20 with Priya" onPress={noop} />
  ),
};

const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
