/**
 * Test-only: text of a rendered screen that the phone's text size can cut off
 * (docs/design/accessibility.md §7; WCAG 1.4.4, 1.4.12).
 *
 * - `lines`: held to a number of lines, with no `adjustsFontSizeToFit` to make up for it.
 * - `scale`: text that doesn't grow with the phone's setting.
 * - `fixed`: inside something with a set height that doesn't scroll, so it is cut when it grows.
 * - `tall`, `wide`: what `narrow.ts` finds running past the bottom or the side of what holds it.
 */
import { screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet, type ViewStyle } from 'react-native';

import { layOut } from './narrow';

type Node = NonNullable<typeof screen.root>;

/** The largest text each phone offers: Android's 200%, and iOS's largest accessibility size. */
export const LARGEST = [
  ['Android’s largest text', 2],
  ['iOS’s largest text', 3.12],
] as const;

/** The icon font's glyphs, in Unicode's private use area, are pictures: they keep their size. */
const ICON = /^[\uE000-\uF8FF\u{F0000}-\u{10FFFF}]*$/u;

const words = (n: Node): string =>
  n.children.map((c) => (typeof c === 'string' ? c : words(c))).join('');

const styleOf = (n: Node) => (StyleSheet.flatten(n.props.style as ViewStyle) ?? {}) as ViewStyle;

export function cutText(): string[] {
  const found = new Set<string>();
  /** `box`: the nearest set height that nothing scrolls inside, by the test ID it is in. */
  const walk = (n: Node, box: string | null, id: string) => {
    const name = (n.props.testID as string | undefined) ?? id;
    const field = n.type === 'TextInput';
    const text = n.type === 'Text' && !ICON.test(words(n).trim());
    if (n.type === 'Text' && !text) return;
    if (n.props['aria-hidden'] === true && /RNSScreen/.test(n.type)) return;
    const { height, maxHeight } = styleOf(n);
    let holds = box;
    if (n.type === 'RCTScrollView') holds = null;
    else if (typeof height === 'number' || typeof maxHeight === 'number') holds = name;
    if (text || field) {
      const what = `${field ? String(n.props.accessibilityLabel) : words(n)} in ${name}`;
      if (n.props.numberOfLines && !n.props.adjustsFontSizeToFit) found.add(`lines: ${what}`);
      if (n.props.allowFontScaling === false || n.props.maxFontSizeMultiplier)
        found.add(`scale: ${what}`);
      if (holds !== null) found.add(`fixed: ${what}`);
      return;
    }
    for (const c of n.children) if (typeof c !== 'string') walk(c, holds, name);
  };
  if (screen.root) walk(screen.root, null, '(no test ID)');
  for (const f of layOut().found) if (/^(?:tall|wide): /.test(f)) found.add(f);
  return [...found];
}

/**
 * Words that lie over others. Boxes in the layout make room for each other as text grows, so that
 * takes a box out of the layout (`position: 'absolute'`) with words in it. One that fills what holds
 * it is a layer of its own (a sheet), as are the navigator's (`RNS…`) and the toast, which goes by
 * itself. Named by the test ID it is in.
 */
export function overlappingText(): string[] {
  const found: string[] = [];
  const walk = (n: Node, id: string) => {
    const name = (n.props.testID as string | undefined) ?? id;
    if (n.props['aria-hidden'] === true || n.props.accessibilityElementsHidden === true) return;
    const s = styleOf(n);
    const fills = [s.top, s.right, s.bottom, s.left].every((v) => v === 0);
    const said = words(n).trim();
    const layer = fills || n.type.startsWith('RNS') || name === 'toast-host';
    if (s.position === 'absolute' && !layer && said && !ICON.test(said))
      found.push(`over: ${said} in ${name}`);
    for (const c of n.children) if (typeof c !== 'string') walk(c, name);
  };
  if (screen.root) walk(screen.root, '(no test ID)');
  return found;
}

/** Opens the app on an ordinary 360 dp phone at `fontScale`; call what it returns to put it back. */
export function enlarge(fontScale: number): () => void {
  const before = Dimensions.get('window');
  const window = { width: 360, height: 780, scale: 3, fontScale };
  Dimensions.set({ window, screen: window });
  return () => Dimensions.set({ window: before, screen: before });
}
