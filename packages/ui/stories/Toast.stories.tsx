import { StyleSheet, View } from 'react-native';

import { Button, showToast, ToastHost } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/Toast', component: ToastHost } satisfies StoryMeta;

export const Default: Story = {
  render: () => (
    <View style={styles.frame}>
      <Button label="Show the toast" onPress={() => showToast('Saved')} />
      <ToastHost />
    </View>
  ),
};

const styles = StyleSheet.create({ frame: { minHeight: 160 } });
