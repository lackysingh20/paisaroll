/**
 * Test-only: the controls of a rendered screen whose hit area is under 48 × 48 dp, the size
 * docs/design/accessibility.md §8 sets. The hit area is the control's own box, as `narrow.ts` lays it
 * out, plus its `hitSlop`. That is a model of the phone's layout; the device checklist has the real one.
 *
 * - `small`: what is read (or the test ID), then the width and height in dp.
 * - `unknown`: a control the layout never reached, so nothing is known about its size.
 */
import { touchTarget } from '@paisaroll/design-tokens';
import { screen } from '@testing-library/react-native';
import type { Insets } from 'react-native';

import { layOut } from './narrow';

type Node = NonNullable<typeof screen.root>;

const words = (n: Node): string =>
  n.children.map((c) => (typeof c === 'string' ? c : words(c))).join('');

/** Something a finger uses: a field, a slider, or anything with a press that isn't a scrim. */
function isControl(n: Node): boolean {
  const p = n.props;
  if (n.type === 'TextInput') return p.editable !== false;
  if (p.accessibilityRole === 'adjustable') return true;
  // A disabled row with no role is read-only: words, not a control.
  if (p.accessibilityState?.disabled === true && !(p.accessibilityRole ?? p.role)) return false;
  return p.accessible !== false && typeof p.onClick === 'function';
}

const hidden = (n: Node) =>
  n.props['aria-hidden'] === true ||
  n.props.accessibilityElementsHidden === true ||
  n.props.importantForAccessibility === 'no-hide-descendants';

export function smallTargets(): string[] {
  const { sizes } = layOut();
  const found = new Set<string>();
  const walk = (n: Node) => {
    if (hidden(n)) return;
    if (isControl(n)) {
      const name = String(n.props.accessibilityLabel ?? n.props.testID ?? words(n));
      const size = sizes.get(n);
      const s = n.props.hitSlop as number | Insets | null | undefined;
      const slop = typeof s === 'number' ? { top: s, bottom: s, left: s, right: s } : (s ?? {});
      if (!size) found.add(`unknown: ${name}`);
      else {
        const w = size.w + (slop.left ?? 0) + (slop.right ?? 0);
        const h = size.h + (slop.top ?? 0) + (slop.bottom ?? 0);
        // Half a dp for the rounding of flex shares.
        if (w < touchTarget - 0.5 || h < touchTarget - 0.5)
          found.add(`small: ${name} is ${Math.round(w)} × ${Math.round(h)}`);
      }
    }
    for (const c of n.children) if (typeof c !== 'string') walk(c);
  };
  if (screen.root) walk(screen.root);
  return [...found];
}
