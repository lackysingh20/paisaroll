import { StyleSheet, View } from 'react-native';

import { MoneyRings, type MoneyRingsProps } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/MoneyRings', component: MoneyRings } satisfies StoryMeta;

const both = (props: Omit<MoneyRingsProps, 'a11yLabel' | 'size'>): Story => ({
  render: () => (
    <View style={styles.row}>
      <MoneyRings {...props} size="sm" a11yLabel="Your money level" />
      <MoneyRings {...props} size="lg" a11yLabel="Your money level" />
    </View>
  ),
});

export const NoQuiz = both({ stage: 'no_quiz' });
export const Rookie = both({ stage: 'rookie', highlightNext: true });
export const Grinder = both({ stage: 'grinder', highlightNext: true });
export const Strategist = both({ stage: 'strategist', highlightNext: true });
export const MoneyMaster = both({ stage: 'money_master', highlightNext: true });
export const HighRoller = both({ stage: 'high_roller' });

/** The biggest jump there is. */
export const LevelUp: Story = {
  render: () => (
    <MoneyRings
      stage="high_roller"
      levelUpFrom="rookie"
      size="lg"
      a11yLabel="You're now The High Roller"
    />
  ),
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 },
});
