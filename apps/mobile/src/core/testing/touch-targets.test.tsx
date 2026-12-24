import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { smallTargets } from './touch-targets';

const press = () => undefined;
const button = { onPress: press, accessibilityRole: 'button', accessibilityLabel: 'Go' } as const;
const box = (width: number, height: number) => ({ width, height });

it.each<[string, ReactElement, string[]]>([
  ['48 square', <Pressable key="k" {...button} style={box(48, 48)} />, []],
  ['too low', <Pressable key="k" {...button} style={box(48, 40)} />, ['small: Go is 48 × 40']],
  ['too narrow', <Pressable key="k" {...button} style={box(40, 48)} />, ['small: Go is 40 × 48']],
  ['made up by a hit slop', <Pressable key="k" {...button} style={box(40, 40)} hitSlop={4} />, []],
  [
    'a hit slop on one side only',
    <Pressable key="k" {...button} style={box(48, 40)} hitSlop={{ top: 4 }} />,
    ['small: Go is 48 × 44'],
  ],
  [
    'sized by its words and padding',
    <Pressable key="k" {...button} style={{ padding: 8 }}>
      <Text style={{ fontSize: 14, lineHeight: 10 }}>Go on and see it all</Text>
    </Pressable>,
    ['small: Go is 750 × 36'],
  ],
  [
    'stretched by its row',
    <View key="k" style={{ flexDirection: 'row' }}>
      <Pressable {...button} style={{ width: 48 }} />
      <View style={box(10, 60)} />
    </View>,
    [],
  ],
  [
    'a text field in a higher box: only the field takes the tap',
    <View key="k" style={{ minHeight: 56, justifyContent: 'center' }}>
      <TextInput accessibilityLabel="Name" style={{ height: 30 }} />
    </View>,
    ['small: Name is 750 × 30'],
  ],
  [
    'a slider',
    <View key="k" accessible accessibilityRole="adjustable" testID="s" style={{ height: 20 }} />,
    ['small: s is 750 × 20'],
  ],
  [
    'inside what scrolls',
    <ScrollView key="k">
      <Pressable {...button} style={box(48, 20)} />
    </ScrollView>,
    ['small: Go is 48 × 20'],
  ],
  [
    'placed on its own: not laid out, so not known',
    <Pressable key="k" {...button} style={{ position: 'absolute', top: 0, ...box(20, 20) }} />,
    ['unknown: Go'],
  ],
  ['a scrim', <Pressable key="k" onPress={press} accessible={false} style={box(20, 20)} />, []],
  [
    'hidden from everyone',
    <View key="k" aria-hidden>
      <Pressable {...button} style={box(20, 20)} />
    </View>,
    [],
  ],
])('%s', async (_, ui, findings) => {
  await render(<View style={{ flex: 1 }}>{ui}</View>);
  expect(smallTargets()).toEqual(findings);
});
