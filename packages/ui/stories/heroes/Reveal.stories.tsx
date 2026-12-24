import { IDENTITIES, paise } from '@paisaroll/engine';
import { StyleSheet, View } from 'react-native';

import { AmountText, Button, Card, Disclaimer, ProvisionalChip, Screen, Text } from '../../src';
import { noop, type StoryMeta } from '../csf';
import { lightAndDark } from './hero';

const identity = IDENTITIES.grinder;
const PLAN = [
  { label: 'Needs', paise: 25_000_00 },
  { label: 'Wants', paise: 15_000_00 },
  { label: 'Save', paise: 10_000_00 },
] as const;

function Reveal() {
  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <Card variant="hero">
        <Text variant="subhead" color="onDark.muted">
          Your money type
        </Text>
        <Text variant="title1" color="text.onInverse">
          {identity.name}
        </Text>
        <Text color="text.onInverse">{identity.line}</Text>
      </Card>
      <ProvisionalChip label="Provisional" />
      <Card variant="outlined">
        <Text variant="headline">Your monthly plan</Text>
        {PLAN.map((row) => (
          <View key={row.label} style={styles.row}>
            <Text>{row.label}</Text>
            <AmountText paise={paise(row.paise)} />
          </View>
        ))}
      </Card>
      <Button label="Save my plan" onPress={noop} />
      <Disclaimer text="General guidance, not advice. PaisaRoll is not a SEBI-registered adviser." />
    </Screen>
  );
}

export default { title: 'Hero screens/P-Reveal' } satisfies StoryMeta;

export const { Light, Dark } = lightAndDark(Reveal);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
});
