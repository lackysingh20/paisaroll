import { paise } from '@paisaroll/engine';
import { StyleSheet, View } from 'react-native';

import { AmountText, Button, Card, Heading, Screen, StepProgress, Text } from '../../src';
import { noop, type StoryMeta } from '../csf';
import { lightAndDark } from './hero';

const GOALS = [
  { name: 'Emergency fund', saved: 60_000_00, target: 1_50_000_00, done: 2, of: 5 },
  { name: 'Goa trip', saved: 12_000_00, target: 30_000_00, done: 2, of: 5 },
] as const;

function Goals() {
  return (
    <Screen>
      <Heading text="Goals" variant="title1" />
      {GOALS.map((g) => (
        <Card key={g.name} variant="outlined">
          <Text variant="headline">{g.name}</Text>
          <View style={styles.row}>
            <AmountText paise={paise(g.saved)} />
            <Text color="text.2">
              {' '}
              of <AmountText paise={paise(g.target)} variant="amountM" />
            </Text>
          </View>
          <StepProgress step={g.done} total={g.of} />
        </Card>
      ))}
      <Button label="Add a goal" variant="secondary" onPress={noop} />
    </Screen>
  );
}

export default { title: 'Hero screens/P-Goals' } satisfies StoryMeta;

export const { Light, Dark } = lightAndDark(Goals);

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'baseline' } });
