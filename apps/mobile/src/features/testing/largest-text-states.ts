/** Test-only: the largest text, in every state of screens.md (largest-text-states tests). */
import { cutText, enlarge, LARGEST, overlappingText } from '@/core/testing/largest-text';

import { everyState } from './every-state';

/** The Edit and Delete behind a swiped row: tapping the row does both (largest-text.test.tsx). */
const SWIPED = /^wide: entry-.*-actions$/;

export function checkStatesAtLargestText(half: 0 | 1) {
  const { it: test } = globalThis;
  let putBack: (() => void) | undefined;
  afterEach(() => putBack?.());
  everyState(half, (name, show) => {
    test.each(LARGEST)(`${name}, at %s`, async (_, fontScale) => {
      putBack = enlarge(fontScale);
      await show();
      expect([...cutText(), ...overlappingText()].filter((f) => !SWIPED.test(f))).toEqual([]);
    });
  });
}
