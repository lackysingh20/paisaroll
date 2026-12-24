import { paise } from '@paisaroll/engine';
import { StyleSheet, View } from 'react-native';

import { AmountText, Card, Screen, Text, VoiceInputBar } from '../../src';
import { noop, type StoryMeta } from '../csf';
import { lightAndDark } from './hero';

function Home() {
  return (
    <Screen>
      <Text variant="title1" accessibilityRole="header">
        Good morning, Asha
      </Text>
      <View style={styles.chips}>
        <Text variant="subhead">120 coins</Text>
        <Text variant="subhead">6-day streak</Text>
      </View>
      <Card variant="hero">
        <Text variant="subhead" color="onDark.muted">
          Left until salary
        </Text>
        <AmountText paise={paise(9_000_00)} variant="amountXL" color="text.onInverse" />
        <Text color="onDark.muted">About ₹409 a day for 22 days</Text>
      </Card>
      <VoiceInputBar
        label="Add a spend"
        placeholder="Aaj 240 ka lunch"
        addLabel="Add"
        onSubmitText={noop}
        onAdd={noop}
      />
      <Card>
        <Text variant="headline">Today</Text>
        <Text>Food is your biggest spend this week.</Text>
      </Card>
    </Screen>
  );
}

export default { title: 'Hero screens/P-Home' } satisfies StoryMeta;

export const { Light, Dark } = lightAndDark(Home);

const styles = StyleSheet.create({ chips: { flexDirection: 'row', gap: 16 } });
