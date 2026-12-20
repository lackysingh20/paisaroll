import { colors } from '@paisaroll/design-tokens';
import { fireEvent, screen, userEvent } from '@testing-library/react-native';
import { Text } from 'react-native';

import { BottomSheet, ConfirmSheet, SCRIM_OPACITY } from '../src';
import { mockReduceMotion, renderThemed } from './utils';

describe('BottomSheet', () => {
  beforeEach(() => mockReduceMotion(false));
  afterEach(() => jest.restoreAllMocks());

  it('has a scrim opacity token (components.md §12, PROPOSED 0.4)', () => {
    expect(SCRIM_OPACITY).toBe(0.4);
  });

  it.each([
    ['light', 'bg', 'ink'],
    ['dark', 'tint', 'bg'],
  ] as const)('sheet and scrim colours in %s', async (scheme, sheet, scrim) => {
    await renderThemed(
      <BottomSheet visible onClose={jest.fn()} testID="sheet">
        <Text>Inside</Text>
      </BottomSheet>,
      scheme,
    );
    const c = colors[scheme];
    expect(screen.getByTestId('sheet')).toHaveStyle({
      backgroundColor: c[sheet],
      borderTopLeftRadius: 24,
    });
    expect(screen.getByTestId('sheet-scrim', { includeHiddenElements: true })).toHaveStyle({
      backgroundColor: c[scrim],
      opacity: SCRIM_OPACITY,
    });
    expect(screen.getByText('Inside')).toBeOnTheScreen();
  });

  it('closes from Android back and from the scrim', async () => {
    const onClose = jest.fn();
    await renderThemed(
      <BottomSheet visible onClose={onClose} testID="sheet">
        <Text>Inside</Text>
      </BottomSheet>,
    );
    await fireEvent(screen.getByTestId('sheet-modal'), 'requestClose');
    await fireEvent.press(screen.getByTestId('sheet-scrim', { includeHiddenElements: true }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('ConfirmSheet', () => {
  beforeEach(() => mockReduceMotion(false));
  afterEach(() => jest.restoreAllMocks());

  const props = {
    visible: true,
    title: 'Start again?',
    body: 'Your answers will be cleared.',
    cancelLabel: 'Keep my answers',
    confirmLabel: 'Start again',
    testID: 'again',
  };

  it('safe option first as the primary button; the title is a header', async () => {
    const onCancel = jest.fn();
    const onConfirm = jest.fn();
    await renderThemed(<ConfirmSheet {...props} onCancel={onCancel} onConfirm={onConfirm} />);
    expect(screen.getByRole('header', { name: 'Start again?' })).toBeOnTheScreen();
    const buttons = screen.getAllByRole('button');
    expect(buttons[0]).toHaveAccessibleName('Keep my answers');
    expect(buttons[0]).toHaveStyle({ backgroundColor: colors.light.primary });
    const user = userEvent.setup();
    await user.press(screen.getByTestId('again-cancel'));
    await user.press(screen.getByTestId('again-confirm'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('standard: the confirm action is secondary', async () => {
    await renderThemed(<ConfirmSheet {...props} onCancel={jest.fn()} onConfirm={jest.fn()} />);
    expect(screen.getByTestId('again-confirm')).toHaveStyle({
      borderColor: colors.light['border.control'],
    });
  });

  it.each(['light', 'dark'] as const)(
    'destructive: the confirm action is the filled destructive button, in %s',
    async (scheme) => {
      await renderThemed(
        <ConfirmSheet {...props} destructive onCancel={jest.fn()} onConfirm={jest.fn()} />,
        scheme,
      );
      expect(screen.getByTestId('again-confirm')).toHaveStyle({
        backgroundColor: colors[scheme].error,
      });
    },
  );
});
