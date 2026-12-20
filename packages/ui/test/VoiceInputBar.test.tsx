import { colors } from '@paisaroll/design-tokens';
import { screen, userEvent } from '@testing-library/react-native';

import { VoiceInputBar, type VoiceInputBarProps } from '../src';
import { renderThemed } from './utils';

function bar(overrides: Partial<VoiceInputBarProps> = {}) {
  return (
    <VoiceInputBar
      label="Add a spend"
      placeholder="Type or say: 'Lunch 250'"
      addLabel="Add"
      onSubmitText={jest.fn()}
      onAdd={jest.fn()}
      {...overrides}
    />
  );
}

describe('VoiceInputBar (typing)', () => {
  it('sends the trimmed text on submit and clears the field', async () => {
    const onSubmitText = jest.fn();
    await renderThemed(bar({ onSubmitText }));
    const input = screen.getByLabelText('Add a spend');
    expect(input).toHaveProp('placeholder', "Type or say: 'Lunch 250'");
    const user = userEvent.setup();
    await user.type(input, '  Lunch 250 ', { submitEditing: true });
    expect(onSubmitText).toHaveBeenCalledWith('Lunch 250');
    expect(input).toHaveDisplayValue('');
  });

  it('ignores an empty submit', async () => {
    const onSubmitText = jest.fn();
    await renderThemed(bar({ onSubmitText }));
    await userEvent.setup().type(screen.getByLabelText('Add a spend'), '   ', {
      submitEditing: true,
    });
    expect(onSubmitText).not.toHaveBeenCalled();
  });

  it('"+" opens the add sheet', async () => {
    const onAdd = jest.fn();
    await renderThemed(bar({ onAdd }), 'dark');
    expect(screen.getByLabelText('Add a spend')).toHaveStyle({
      backgroundColor: colors.dark.tint,
    });
    await userEvent.setup().press(screen.getByRole('button', { name: 'Add' }));
    expect(onAdd).toHaveBeenCalled();
  });
});
