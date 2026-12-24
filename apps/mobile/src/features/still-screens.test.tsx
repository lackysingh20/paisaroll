/**
 * With Reduce Motion on, nothing in the app moves (docs/design/motion-haptics.md §8.2): on every screen
 * as it opens, and when each of its controls is pressed. Fades stay. Animations start here but never
 * run, so anything that would slide, zoom or grow is caught at its first frame.
 */
import { durations } from '@paisaroll/design-tokens';
import { fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated, StyleSheet, type ViewStyle } from 'react-native';

import { endEveryScreen, everyScreen, show, startEveryScreen } from './testing/every-screen';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
}));

type Node = NonNullable<typeof screen.root>;

/** Where a transform leaves an element where it was drawn. A turn is part of a drawing, not motion. */
const still = (t: Record<string, unknown>) =>
  Object.entries(t).every(([k, v]) =>
    k.startsWith('translate') ? v === 0 : k.startsWith('scale') ? v === 1 : true,
  );

function each(visit: (n: Node) => void) {
  const walk = (n: Node) => {
    visit(n);
    for (const c of n.children) if (typeof c !== 'string') walk(c);
  };
  if (screen.root) walk(screen.root);
}

/** Elements drawn away from where they were laid out, by test ID. */
function moved(): string[] {
  const found: string[] = [];
  each((n) => {
    const { transform } = (StyleSheet.flatten(n.props.style as ViewStyle) ?? {}) as ViewStyle;
    if (Array.isArray(transform) && !transform.every((t) => still(t as Record<string, unknown>)))
      found.push(`${String(n.props.testID ?? n.type)} ${JSON.stringify(transform)}`);
  });
  return found;
}

let timing: jest.SpyInstance;
let loop: jest.SpyInstance;
const longest = () => Math.max(0, ...timing.mock.calls.map(([, c]) => c.duration as number));

beforeEach(async () => {
  await startEveryScreen();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const held = () => ({ start: jest.fn(), stop: jest.fn(), reset: jest.fn() });
  timing = jest.spyOn(Animated, 'timing').mockImplementation(held as never);
  loop = jest.spyOn(Animated, 'loop').mockImplementation(held as never);
});
afterEach(async () => {
  jest.restoreAllMocks();
  await endEveryScreen();
});

it.each(everyScreen)('%s', async (_, s) => {
  await show(s);
  const first = moved();
  expect(loop).not.toHaveBeenCalled();
  // P-Reveal's fades keep their timeline (§8.2); no other is longer than `medium`.
  expect(longest()).toBeLessThanOrEqual(durations.medium);

  const controls: Node[] = [];
  each((n) => {
    if (typeof n.props.onClick === 'function' && n.props.accessible !== false) controls.push(n);
  });
  for (const control of controls) {
    await fireEvent(control, 'pressIn');
    expect(moved()).toEqual(first);
  }

  // A step not reached yet is drawn as an empty bar. That is where it rests, so it isn't motion.
  if (first.length) {
    await screen.unmount();
    timing.mockRestore();
    await show(s);
    expect(first).toEqual(moved());
  }
});
