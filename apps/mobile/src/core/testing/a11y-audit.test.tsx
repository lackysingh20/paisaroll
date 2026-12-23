import { render } from '@testing-library/react-native';
import { Pressable, Text, View } from 'react-native';

import { auditA11y } from './a11y-audit';

const go = () => undefined;

it('passes a labelled 48 button, words for money and dates, and matching hiding', async () => {
  await render(
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Rent, five thousand rupees"
        onPress={go}
        style={{ minHeight: 40 }}
        hitSlop={{ top: 4, bottom: 4 }}
      >
        <Text>₹5,000</Text>
      </Pressable>
      <Text accessibilityLabel="1 December">1 Dec</Text>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text>₹5</Text>
      </View>
      <Pressable accessible={false} onPress={go} />
    </View>,
  );
  expect(auditA11y()).toEqual([]);
});

it('lists what fails', async () => {
  await render(
    <View>
      <Pressable testID="bare" onPress={go} style={{ height: 40 }} />
      <Text>₹5,000</Text>
      <Text accessibilityLabel="Due 1 Dec">Due</Text>
      <Text numberOfLines={1}>Long</Text>
      <View accessibilityElementsHidden testID="half" />
    </View>,
  );
  expect(auditA11y()).toEqual([
    'role: bare',
    'label: bare',
    'size: bare',
    'money: ₹5,000',
    'month: Due 1 Dec',
    'cut: Long',
    'hidden: half',
  ]);
});

it('lists a control inside another, which VoiceOver never reaches', async () => {
  await render(
    <Pressable accessibilityRole="button" accessibilityLabel="Open" onPress={go}>
      <Pressable accessibilityRole="button" accessibilityLabel="Add" onPress={go} testID="inner" />
    </Pressable>,
  );
  expect(auditA11y()).toEqual(['nested: inner']);
});
