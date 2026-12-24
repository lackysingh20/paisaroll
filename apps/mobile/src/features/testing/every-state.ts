/**
 * Test-only: every state in the States column of screens.md, for a check that runs over all of them.
 * The states and the steps to each are screen-states.test.tsx's own: its tests run here again, and
 * `check` says what to do with each. In two halves so that Jest runs them side by side.
 */
declare function require(id: string): unknown;

type Test = (name: string, steps: () => Promise<void>) => void;

/** `check` registers its tests for one state, `name`; `show` opens it in a test of its own. */
export function everyState(
  half: 0 | 1,
  check: (name: string, show: () => Promise<void>) => void,
): void {
  const { it: test } = globalThis;
  let count = 0;
  const one: Test = (name, steps) => {
    // The one test that isn't a state reads the doc only.
    if (name.startsWith('every state in screens.md')) return;
    if (count++ % 2 !== half) return;
    check(name, async () => {
      await steps();
      // "P-Spends day-1 variant, light" without what `check` added.
      const full = expect.getState().currentTestName!;
      const state = full.slice(0, full.lastIndexOf(name) + name.length);
      // Loaded here, once screen-states.test.tsx has mocked the network.
      const { STEPS } = require('./state-steps') as typeof import('./state-steps');
      await STEPS[state]?.();
    });
  };
  // A question for the owner has nothing to show; it is listed by screen-states.test.tsx.
  globalThis.it = Object.assign(one, { todo: () => undefined }) as unknown as typeof it;
  try {
    require('../screen-states.test');
  } finally {
    globalThis.it = test;
  }
}
