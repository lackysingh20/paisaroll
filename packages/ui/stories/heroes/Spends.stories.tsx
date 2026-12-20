import { paise } from '@paisaroll/engine';

import { EntryRow, Heading, Screen, Text, VoiceInputBar } from '../../src';
import { noop, type StoryMeta } from '../csf';
import { lightAndDark } from './hero';

function Spends() {
  return (
    <Screen>
      <Heading text="Spends" variant="title1" />
      <VoiceInputBar
        label="Add a spend"
        placeholder="Aaj 240 ka lunch"
        addLabel="Add"
        onSubmitText={noop}
        onAdd={noop}
      />
      <Text variant="footnote" color="text.2">
        Today
      </Text>
      <EntryRow
        title="Auto"
        subtitle="Travel · 6:40 pm"
        amount={paise(12_000)}
        direction="out"
        accessibilityLabel="Auto, Travel, 6:40 pm, one hundred twenty rupees spent. Waiting to sync"
        pendingLabel="Waiting to sync"
        onPress={noop}
      />
      <EntryRow
        title="Lunch"
        subtitle="Food · 1:15 pm"
        amount={paise(25_000)}
        direction="out"
        accessibilityLabel="Lunch, Food, 1:15 pm, two hundred fifty rupees spent"
        onPress={noop}
      />
      <Text variant="footnote" color="text.2">
        Yesterday
      </Text>
      <EntryRow
        title="Salary"
        subtitle="Income · 9:00 am"
        amount={paise(50_00_000)}
        direction="in"
        accessibilityLabel="Salary, income, fifty thousand rupees received"
        onPress={noop}
      />
    </Screen>
  );
}

export default { title: 'Hero screens/P-Spends' } satisfies StoryMeta;

export const { Light, Dark } = lightAndDark(Spends);
