/**
 * Test-only: the outline of every state in the States column of screens.md, in light and dark. The
 * states and the steps to each are screen-states.test.tsx's own: its tests run here again, and what
 * is on the screen when one ends is the snapshot. In two halves so that Jest runs them side by side.
 */
import type { ColorScheme } from '@paisaroll/design-tokens';

import { screenTree } from './screen-tree';

declare function require(id: string): unknown;

type Test = (name: string, steps: () => Promise<void>) => void;

export function snapshotStates(half: 0 | 1, setScheme: (scheme: ColorScheme) => void) {
  const { it: test } = globalThis;
  let count = 0;
  const twice: Test = (name, steps) => {
    // The one test that isn't a state reads the doc only.
    if (name.startsWith('every state in screens.md')) return;
    if (count++ % 2 !== half) return;
    const shown = async () => {
      await steps();
      // "P-Spends day-1 variant, light" without the scheme.
      const state = expect.getState().currentTestName!.replace(/, (light|dark)$/, '');
      // Loaded here, once screen-states.test.tsx has mocked the network.
      const { STEPS } = require('./state-steps') as typeof import('./state-steps');
      await STEPS[state]?.();
      return screenTree();
    };
    let light: string | undefined;
    test(`${name}, light`, async () => {
      setScheme('light');
      light = await shown();
      expect(`\n${light}\n`).toMatchSnapshot();
    });
    // Both say the same, so there is one outline to review.
    test(`${name}, dark`, async () => {
      setScheme('dark');
      const dark = await shown();
      if (light !== undefined) expect(dark).toBe(light);
    });
  };
  // A question for the owner has nothing to show; it is listed by screen-states.test.tsx.
  globalThis.it = Object.assign(twice, { todo: () => undefined }) as unknown as typeof it;
  try {
    require('../screen-states.test');
  } finally {
    globalThis.it = test;
  }
}
