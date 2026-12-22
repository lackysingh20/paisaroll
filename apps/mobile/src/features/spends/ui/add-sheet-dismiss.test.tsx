/**
 * AddSheet runs a choice, or reports a dismiss, only once the sheet has gone (motion-haptics.md §5),
 * so `/add`, which is only this sheet, can leave the route without losing the choice.
 */
import { ThemeProvider } from '@paisaroll/ui';
import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';

import { AddSheet } from './AddSheet';

async function setup() {
  const calls: string[] = [];
  const props = {
    onClose: () => calls.push('close'),
    onChoose: (c: string) => calls.push(`choose:${c}`),
    onDismissed: () => calls.push('dismissed'),
    canMarkNoSpend: true,
    offline: false,
  };
  const at = (visible: boolean) => (
    <ThemeProvider scheme="light">
      <AddSheet visible={visible} {...props} />
    </ThemeProvider>
  );
  const view = await render(at(true));
  const hide = () => view.rerender(at(false));
  return { calls, hide };
}

describe('AddSheet: after the sheet has gone', () => {
  it('a choice runs once the sheet has closed, and is not a dismiss', async () => {
    const { calls, hide } = await setup();
    await userEvent.setup().press(await screen.findByTestId('add-spend'));
    expect(calls).toEqual(['close']);
    await hide();
    expect(calls).toEqual(['close', 'choose:spend']);
  });

  it('closing without a choice reports a dismiss', async () => {
    const { calls, hide } = await setup();
    // Android back (the Modal's request to close).
    fireEvent(await screen.findByTestId('add-sheet-modal'), 'requestClose');
    expect(calls).toEqual(['close']);
    await hide();
    expect(calls).toEqual(['close', 'dismissed']);
  });
});
