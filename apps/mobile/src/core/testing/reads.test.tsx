import { render } from '@testing-library/react-native';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';

import { inReadingOrder, reads } from './reads';

const Row = ({ label }: { label: string }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label}>
    <Text>{label} in short</Text>
  </Pressable>
);

describe('reads', () => {
  it('stops at texts, boxes and controls in the order of the tree, with their roles', async () => {
    await render(
      <View>
        <Text accessibilityRole="header">Your plan</Text>
        <TextInput accessibilityLabel="Amount" />
        <Row label="Save" />
      </View>,
    );
    expect(reads()).toEqual(['[header] Your plan', 'Amount', '[button] Save']);
  });

  it('reads a group as one stop, by the words of its parts', async () => {
    await render(
      <View accessible>
        <Text>Income</Text>
        <Text accessibilityLabel="five hundred rupees">₹500</Text>
        <Text aria-hidden>·</Text>
      </View>,
    );
    expect(reads()).toEqual(['Income, five hundred rupees']);
  });

  it('leaves out what is hidden, and text that is only seen', async () => {
    await render(
      <View>
        <View aria-hidden>
          <Text>Hidden on both</Text>
        </View>
        <View importantForAccessibility="no-hide-descendants">
          <Text>Hidden on Android</Text>
        </View>
        <Text accessible={false} importantForAccessibility="no">
          ₹
        </Text>
        <Text>Shown</Text>
      </View>,
    );
    expect(reads()).toEqual(['Shown']);
  });

  it('reads only the open sheet', async () => {
    await render(
      <View>
        <Text>Behind</Text>
        <Modal visible>
          <Text>In the sheet</Text>
        </Modal>
      </View>,
    );
    expect(reads()).toEqual(['In the sheet']);
  });
});

describe('inReadingOrder', () => {
  const screenOf = (...labels: string[]) =>
    render(
      <View>
        {labels.map((l, i) => (
          <Row key={i} label={l} />
        ))}
      </View>,
    );

  it('gives the stops back as asked when the screen reads them so, others in between or not', async () => {
    await screenOf('Back', 'Rent', 'Not sure', 'Food', 'Not sure', 'Next');
    const asked = ['[button] Back', /Not sure/, '[button] Food', /Not sure/, '[button] Next'];
    expect(inReadingOrder(asked)).toEqual(asked);
  });

  it('gives them in the order read when it is another', async () => {
    await screenOf('Close', 'Amount', 'Save');
    expect(inReadingOrder([/Amount/, /Save/, /Close/])).toEqual([/Close/, /Amount/, /Save/]);
  });

  it('says which one is not read', async () => {
    await screenOf('Amount');
    expect(inReadingOrder([/Save/, /Amount/])).toEqual([/Amount/, { notRead: /Save/ }]);
  });
});
