import { StyleSheet, View } from 'react-native';

import { Button, Disclaimer, Heading, Screen, Text } from '../../src';
import { noop, type StoryMeta } from '../csf';
import { lightAndDark } from './hero';

function Welcome() {
  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.hero}>
        <Heading text="Turn your salary into a plan" variant="title1" />
        <Text color="text.2">Five short questions. A plan that fits your month.</Text>
      </View>
      <View style={styles.actions}>
        <Button label="Get started" onPress={noop} />
        <Button label="I already have an account" variant="text" onPress={noop} />
      </View>
      <Disclaimer text="PaisaRoll is not a bank, NBFC or SEBI-registered adviser." />
    </Screen>
  );
}

export default { title: 'Hero screens/P-Welcome' } satisfies StoryMeta;

export const { Light, Dark } = lightAndDark(Welcome);

const styles = StyleSheet.create({
  hero: { flex: 1, justifyContent: 'center', gap: 12 },
  actions: { gap: 8 },
});
