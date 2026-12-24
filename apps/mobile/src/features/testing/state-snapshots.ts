/**
 * Test-only: the outline of every state in the States column of screens.md, in light and dark: what is
 * on the screen once the state's steps are done.
 */
import type { ColorScheme } from '@paisaroll/design-tokens';

import { everyState } from './every-state';
import { screenTree } from './screen-tree';

export function snapshotStates(half: 0 | 1, setScheme: (scheme: ColorScheme) => void) {
  const { it: test } = globalThis;
  everyState(half, (name, show) => {
    let light: string | undefined;
    test(`${name}, light`, async () => {
      setScheme('light');
      await show();
      light = screenTree();
      expect(`\n${light}\n`).toMatchSnapshot();
    });
    // Both say the same, so there is one outline to review.
    test(`${name}, dark`, async () => {
      setScheme('dark');
      await show();
      if (light !== undefined) expect(screenTree()).toBe(light);
    });
  });
}
