import { render } from '@testing-library/react-native';
import { Dimensions, ScrollView, Text, View, type ViewStyle } from 'react-native';

import { whatDoesntFit } from './narrow';

const upright = Dimensions.get('window');
beforeEach(() => {
  const window = { width: 320, height: 400, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
});
afterEach(() => Dimensions.set({ window: upright, screen: upright }));

const Box = ({ id, ...style }: ViewStyle & { id: string }) => <View testID={id} style={style} />;
const row: ViewStyle = { flexDirection: 'row', gap: 8 };
const LONG = 'A sentence that is much longer than the row it is in, whichever way you look';

it.each([
  [
    'two that fit',
    <View key="k" testID="r" style={row}>
      <Box id="a" width={156} />
      <Box id="b" width={156} />
    </View>,
    [],
  ],
  [
    'two that don’t',
    <View key="k" testID="r" style={row}>
      <Box id="a" width={160} />
      <Box id="b" width={160} />
    </View>,
    ['wide: r'],
  ],
  [
    'the same, wrapping',
    <View key="k" testID="r" style={[row, { flexWrap: 'wrap' }]}>
      <Box id="a" width={160} />
      <Box id="b" width={160} />
    </View>,
    [],
  ],
  [
    'words that give way to a box',
    <View key="k" testID="r" style={row}>
      <Text style={{ flex: 1 }}>{LONG}</Text>
      <Box id="b" width={48} />
    </View>,
    [],
  ],
  [
    'words that don’t: they push it off the screen',
    <View key="k" testID="r" style={row}>
      <Text>{LONG}</Text>
      <Box id="b" width={48} />
    </View>,
    ['wide: r'],
  ],
  [
    'a set width wider than its padded parent',
    <View key="k" testID="p" style={{ paddingHorizontal: 16 }}>
      <Box id="a" width={300} />
    </View>,
    ['wide: a'],
  ],
  [
    'an amount squeezed into too little room',
    <View key="k" testID="r" style={row}>
      <Text testID="t" style={{ flex: 1 }}>
        ₹10,00,000
      </Text>
      <Box id="b" width={280} />
    </View>,
    ['amount: t'],
  ],
  [
    'more than the window is high, with nothing to scroll',
    <View key="k" testID="p" style={{ flex: 1 }}>
      <Box id="a" height={300} />
      <Box id="b" height={120} />
    </View>,
    ['tall: p'],
  ],
  [
    'the same, scrolling',
    <ScrollView key="k" testID="p" style={{ flex: 1 }}>
      <Box id="a" height={300} />
      <Box id="b" height={120} />
    </ScrollView>,
    [],
  ],
  [
    'a header that leaves the scrolling part under it no room',
    <View key="k" testID="p" style={{ flex: 1 }}>
      <Box id="a" height={360} />
      <ScrollView testID="b">
        <Box id="c" height={300} />
      </ScrollView>
    </View>,
    ['tall: p'],
  ],
  [
    'the padding of what scrolls',
    <ScrollView key="k" contentContainerStyle={{ padding: 16 }}>
      <Box id="a" width={300} />
    </ScrollView>,
    ['wide: a'],
  ],
  [
    'a tab, which is laid over the window',
    <View key="k" style={{ position: 'absolute', width: '100%', height: '100%' }}>
      <Box id="a" width={330} />
    </View>,
    ['wide: a'],
  ],
  [
    'text in a box of a set height',
    <View key="k" testID="p" style={{ width: 100, height: 20 }}>
      <Text>{LONG}</Text>
    </View>,
    ['tall: p'],
  ],
])('%s', async (_, ui, findings) => {
  await render(<View style={{ flex: 1 }}>{ui}</View>);
  expect(whatDoesntFit()).toEqual(findings);
});
