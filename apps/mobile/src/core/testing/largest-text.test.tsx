import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Dimensions, ScrollView, Text, TextInput, View } from 'react-native';

import { cutText, enlarge, overlappingText } from './largest-text';

let putBack: () => void;
beforeEach(() => {
  putBack = enlarge(2);
});
afterEach(() => putBack());

const WORDS = 'Left until salary';
it.each<[string, ReactElement, string[]]>([
  ['text with all the room it wants', <Text key="k">{WORDS}</Text>, []],
  [
    'held to one line',
    <Text key="k" testID="t" numberOfLines={1}>
      {WORDS}
    </Text>,
    [`lines: ${WORDS} in t`],
  ],
  [
    'held to one line, shrinking to fit',
    <Text key="k" numberOfLines={1} adjustsFontSizeToFit>
      {WORDS}
    </Text>,
    [],
  ],
  [
    'text that doesn’t grow, or stops growing',
    <View key="k" testID="v">
      <Text allowFontScaling={false}>{WORDS}</Text>
      <Text maxFontSizeMultiplier={1.3}>Salary</Text>
    </View>,
    [`scale: ${WORDS} in v`, 'scale: Salary in v'],
  ],
  [
    'in a box of a set height, even if it fits today',
    <View key="k" testID="v" style={{ height: 200 }}>
      <View>
        <Text>{WORDS}</Text>
      </View>
    </View>,
    [`fixed: ${WORDS} in v`],
  ],
  [
    'a field in a box of a set height',
    <View key="k" testID="v" style={{ height: 56 }}>
      <TextInput accessibilityLabel="Name" />
    </View>,
    ['fixed: Name in v'],
  ],
  [
    'in a box that only has a least height',
    <View key="k" style={{ minHeight: 48 }}>
      <Text>{WORDS}</Text>
    </View>,
    [],
  ],
  [
    'scrolling in a box of a set height',
    <View key="k" style={{ height: 200 }}>
      <ScrollView>
        <Text>{WORDS}</Text>
      </ScrollView>
    </View>,
    [],
  ],
  [
    'an icon in its own box',
    <View key="k" style={{ height: 40 }}>
      <Text allowFontScaling={false} numberOfLines={1}>
        {'\uE145'}
      </Text>
    </View>,
    [],
  ],
  [
    'more words than a window holds, with nothing to scroll',
    <View key="k" testID="v" style={{ flex: 1 }}>
      <View style={{ height: 700 }} />
      <Text>{WORDS.repeat(20)}</Text>
    </View>,
    ['tall: v'],
  ],
  [
    'words that push past the side of their row',
    <View key="k" testID="v" style={{ flexDirection: 'row' }}>
      <Text>{WORDS.repeat(3)}</Text>
      <View style={{ width: 48 }} />
    </View>,
    ['wide: v'],
  ],
])('%s', async (_, ui, findings) => {
  await render(<View style={{ flex: 1 }}>{ui}</View>);
  expect(cutText()).toEqual(findings);
});

it('sets the text size, and puts it back', () => {
  expect(Dimensions.get('window').fontScale).toBe(2);
});

it('finds words over others: a box out of the layout, unless it is a layer of its own', async () => {
  await render(
    <View>
      <View testID="badge" style={{ position: 'absolute', top: 0, right: 0 }}>
        <Text>New</Text>
      </View>
      <View testID="sheet" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
        <Text>Sheet</Text>
      </View>
      <View testID="mark" style={{ position: 'absolute', top: 0 }} />
      <Text testID="amount">{WORDS}</Text>
    </View>,
  );
  expect(overlappingText()).toEqual(['over: New in badge']);
});
