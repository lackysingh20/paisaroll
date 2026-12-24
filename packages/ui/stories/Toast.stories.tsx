import { StyleSheet, View } from 'react-native';

import { Button, showToast, ToastHost } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

export default { title: 'Components/Toast', component: ToastHost } satisfies StoryMeta;

export const Default: Story = {
  render: () => (
    <View style={styles.frame}>
      <Button label="Show the toast" onPress={() => showToast('Saved')} />
      <ToastHost />
    </View>
  ),
};
export const LongText: Story = {
  render: () => (
    <View style={styles.frame}>
      <Button
        label="Show a long toast"
        onPress={() =>
          showToast('You’re offline. We’ll ask again next time you open the app and have a signal.')
        }
      />
      <ToastHost />
    </View>
  ),
};
export const WithAction: Story = {
  render: () => (
    <View style={styles.frame}>
      <Button
        label="Show the toast with Undo"
        onPress={() =>
          showToast('Deleted', undefined, { label: 'Undo', onPress: noop, onClose: noop })
        }
      />
      <ToastHost closeLabel="Close" />
    </View>
  ),
};

const styles = StyleSheet.create({ frame: { minHeight: 160 } });
