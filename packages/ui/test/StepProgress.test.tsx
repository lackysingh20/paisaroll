import { colors } from '@paisaroll/design-tokens';
import { screen } from '@testing-library/react-native';

import { StepProgress } from '../src';
import { renderThemed } from './utils';

describe('StepProgress', () => {
  it.each(['light', 'dark'] as const)(
    'fills done and current with primary, upcoming with tint, in %s',
    async (scheme) => {
      await renderThemed(<StepProgress step={2} total={5} label="Step 2 of 5" />, scheme);
      const c = colors[scheme];
      const segments = screen.getAllByTestId('step-segment', { includeHiddenElements: true });
      expect(segments).toHaveLength(5);
      expect(segments[1]).toHaveStyle({ backgroundColor: c.primary });
      expect(segments[2]).toHaveStyle({ backgroundColor: c.tint });
    },
  );

  it('is hidden from screen readers (the heading carries the count)', async () => {
    await renderThemed(<StepProgress step={1} total={5} label="Step 1 of 5" />);
    expect(screen.queryByText('Step 1 of 5')).toBeNull();
    expect(screen.getByText('Step 1 of 5', { includeHiddenElements: true })).toBeTruthy();
  });
});
