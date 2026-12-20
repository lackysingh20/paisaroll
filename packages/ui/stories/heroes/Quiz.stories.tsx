import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Button,
  Heading,
  QuizAmountInput,
  Screen,
  StepProgress,
  type QuizAmountValue,
} from '../../src';
import { noop, type StoryMeta } from '../csf';
import { lightAndDark } from './hero';

const SCALE = [10_000, 25_000, 50_000, 75_000, 1_00_000, 2_00_000] as const;
const STRINGS = {
  notSure: 'Not sure',
  optional: '(optional)',
  amountA11y: (label: string, amount: string) => `${label}, ${amount}`,
  sliderA11y: (label: string) => `${label} slider`,
};

function Quiz() {
  const [value, setValue] = useState<QuizAmountValue | undefined>({
    kind: 'amount',
    paise: 50_000_00,
  });
  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.header}>
        <Button label="Close" variant="text" onPress={noop} />
        <Button label="Do it later" variant="text" onPress={noop} />
      </View>
      <StepProgress step={1} total={5} label="Step 1 of 5" />
      <Heading text="What lands in your account each month?" />
      <QuizAmountInput
        label="Monthly salary, after tax"
        helper="It sets the size of your plan."
        value={value}
        onChange={setValue}
        scale={SCALE}
        strings={STRINGS}
      />
      <Button label="Next" onPress={noop} />
    </Screen>
  );
}

export default { title: 'Hero screens/P-Quiz' } satisfies StoryMeta;

export const { Light, Dark } = lightAndDark(Quiz);

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between' },
});
