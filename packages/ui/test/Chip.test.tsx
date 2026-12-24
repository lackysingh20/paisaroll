import { colors } from '@paisaroll/design-tokens';
import { screen, userEvent } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { createRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { ChipGroup, setHapticsEnabled, type ChipGroupRef } from '../src';
import { renderThemed } from './utils';

// The test renderer has no native tags: the instance, to see which chip gets focus.
jest.mock('react-native/Libraries/ReactNative/RendererProxy', () => ({
  ...jest.requireActual('react-native/Libraries/ReactNative/RendererProxy'),
  findNodeHandle: (ref: unknown) => ref,
}));
interface Shown {
  props: Record<string, unknown>;
}

const options = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
  { value: 'unsure', label: 'Not sure' },
] as const;
type Answer = (typeof options)[number]['value'];

function Insurance({ onChange }: { onChange?: (v: Answer) => void }) {
  const [value, setValue] = useState<Answer | null>(null);
  return (
    <ChipGroup
      label="Do you have health insurance?"
      options={options}
      value={value}
      onChange={(v) => {
        setValue(v);
        onChange?.(v);
      }}
    />
  );
}

describe('ChipGroup test IDs', () => {
  it('gives each chip "<testID>-<value>" when the group has a testID', async () => {
    await renderThemed(
      <ChipGroup label="Cover" options={options} value={null} onChange={() => {}} testID="cover" />,
    );
    expect(screen.getByTestId('cover-yes')).toBeTruthy();
    expect(screen.getByTestId('cover-unsure')).toBeTruthy();
  });

  it('gives chips no test ID when the group has none', async () => {
    await renderThemed(
      <ChipGroup label="Cover" options={options} value={null} onChange={() => {}} />,
    );
    expect(screen.queryByTestId('undefined-yes')).toBeNull();
  });
});

describe('ChipGroup (single-select)', () => {
  afterEach(() => {
    jest.clearAllMocks();
    setHapticsEnabled(true);
  });

  it('is a radio group labelled by its question, with nothing pre-selected', async () => {
    await renderThemed(<Insurance />);
    // The group is a container, not one accessibility element, so the chips stay reachable.
    expect(screen.getByLabelText('Do you have health insurance?')).toHaveProp(
      'accessibilityRole',
      'radiogroup',
    );
    for (const radio of screen.getAllByRole('radio')) expect(radio).not.toBeChecked();
  });

  it('selects one option at a time and treats "Not sure" as a full answer', async () => {
    const onChange = jest.fn();
    const user = userEvent.setup();
    await renderThemed(<Insurance onChange={onChange} />);
    await user.press(screen.getByRole('radio', { name: 'Yes' }));
    await user.press(screen.getByRole('radio', { name: 'Not sure' }));
    expect(onChange).toHaveBeenLastCalledWith('unsure');
    expect(screen.getByRole('radio', { name: 'Not sure' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Yes' })).not.toBeChecked();
  });

  it('selected chip uses primary + onPrimary', async () => {
    await renderThemed(<Insurance />);
    await userEvent.setup().press(screen.getByRole('radio', { name: 'No' }));
    expect(screen.getByRole('radio', { name: 'No' })).toHaveStyle({
      backgroundColor: colors.light.primary,
    });
    expect(screen.getByText('No')).toHaveStyle({ color: colors.light.onPrimary });
  });

  it('plays one selection haptic per change, none when re-pressing the same chip', async () => {
    const user = userEvent.setup();
    await renderThemed(<Insurance />);
    await user.press(screen.getByRole('radio', { name: 'Yes' }));
    await user.press(screen.getByRole('radio', { name: 'Yes' }));
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('plays no haptic when haptics are turned off', async () => {
    setHapticsEnabled(false);
    await renderThemed(<Insurance />);
    await userEvent.setup().press(screen.getByRole('radio', { name: 'Yes' }));
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  });

  it('has a 48 touch target (40 visual + hit slop)', async () => {
    await renderThemed(<Insurance />);
    const chip = screen.getByRole('radio', { name: 'Yes' });
    expect(chip).toHaveStyle({ minHeight: 40 });
    expect(chip).toHaveProp('hitSlop', { top: 4, bottom: 4 });
  });

  it('one character wide: 48 across too, by hit slop within the gap between chips', async () => {
    await renderThemed(
      <ChipGroup
        label="Due on"
        options={[
          { value: '1', label: '1' },
          { value: '12', label: '12' },
        ]}
        value={null}
        onChange={jest.fn()}
      />,
    );
    expect(screen.getByRole('radio', { name: '1' })).toHaveProp('hitSlop', {
      top: 4,
      bottom: 4,
      left: 3,
      right: 3,
    });
    expect(screen.getByRole('radio', { name: '12' })).toHaveProp('hitSlop', { top: 4, bottom: 4 });
  });

  it('its ref sends the screen reader to the first chip', async () => {
    const focus = jest.spyOn(AccessibilityInfo, 'setAccessibilityFocus').mockReturnValue(undefined);
    const group = createRef<ChipGroupRef>();
    await renderThemed(
      <ChipGroup ref={group} label="Q" options={options} value={null} onChange={jest.fn()} />,
    );
    group.current!.focus();
    expect(focus.mock.calls.map(([node]) => (node as unknown as Shown).props)).toEqual([
      expect.objectContaining({ accessibilityLabel: 'Yes' }),
    ]);
  });
});
