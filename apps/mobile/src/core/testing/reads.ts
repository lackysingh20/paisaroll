/**
 * Test-only: what TalkBack and VoiceOver stop at on a rendered screen, in the order they come to it
 * (docs/design/accessibility.md §6). Both follow the order of the view tree, so that is what this walks.
 *
 * Each stop is what is read: a control's or a grouped element's label, or a text's words, with its role
 * in brackets when it has one: `[header] Your monthly plan`. Hidden elements, the tabs and screens
 * underneath are left out, and an open sheet hides what is behind it.
 */
import { screen } from '@testing-library/react-native';

type Node = NonNullable<typeof screen.root>;

/** The icon font's glyphs, in Unicode's private use area. */
const ICONS = /[\uE000-\uF8FF\u{F0000}-\u{10FFFF}]/gu;

const words = (n: Node): string =>
  n.children.map((c) => (typeof c === 'string' ? c : words(c))).join('');

const hidden = (p: Record<string, unknown>) =>
  p['aria-hidden'] === true ||
  p.accessibilityElementsHidden === true ||
  p.importantForAccessibility === 'no-hide-descendants';

/** A tab that isn't the one shown stays mounted; the native tab bar takes it off the screen. */
const otherTab = (n: Node) => /^RNSTabsScreen/.test(n.type) && n.props.pointerEvents === 'none';

/** Text that is part of the picture, such as the ₹ in an amount box: seen, not stopped at. */
const passedOver = (p: Record<string, unknown>) =>
  p.accessible === false && p.importantForAccessibility === 'no';

/** The words of the parts of a group that has no label of its own. */
function parts(n: Node): string {
  if (hidden(n.props)) return '';
  if (n.props.accessibilityLabel) return String(n.props.accessibilityLabel);
  if (n.type === 'Text') return words(n).replace(ICONS, '').trim();
  return n.children
    .map((c) => (typeof c === 'string' ? c : parts(c)))
    .filter(Boolean)
    .join(', ');
}

export function reads(): string[] {
  const out: string[] = [];
  let sheet = -1;
  const walk = (n: Node) => {
    const p = n.props;
    if (hidden(p) || otherTab(n)) return;
    // A sheet takes the screen over: only its own stops count, to the end of the tree.
    if (/Modal/.test(n.type)) sheet = out.length;
    if (n.type === 'Text' && passedOver(p)) return;
    const one = n.type === 'Text' || n.type === 'TextInput' || p.accessible === true;
    if (!one) {
      for (const c of n.children) if (typeof c !== 'string') walk(c);
      return;
    }
    const said = String(p.accessibilityLabel ?? parts(n));
    if (said) out.push(p.accessibilityRole ? `[${p.accessibilityRole}] ${said}` : said);
  };
  if (screen.root) walk(screen.root);
  return sheet >= 0 ? out.slice(sheet) : out;
}

/** A stop, by its exact words or by a pattern. */
export type Stop = string | RegExp;

/**
 * The given stops in the order the screen reads them, for `expect(inReadingOrder(stops)).toEqual(stops)`.
 * One the screen doesn't read comes last, marked `not read`. Stops that aren't asked for are passed over.
 */
export function inReadingOrder(stops: readonly Stop[]): (Stop | { notRead: Stop })[] {
  const all = reads();
  let from = 0;
  // Two stops may share a pattern (an amount's Not sure on every row), so each looks past the one before.
  const at = stops.map((stop) => {
    const is = (s: string) => (typeof stop === 'string' ? s === stop : stop.test(s));
    const next = all.findIndex((s, i) => i >= from && is(s));
    const i = next >= 0 ? next : all.findIndex(is);
    if (i >= 0) from = i + 1;
    return { stop, i };
  });
  return [
    ...at
      .filter((s) => s.i >= 0)
      .sort((a, b) => a.i - b.i)
      .map((s) => s.stop),
    ...at.filter((s) => s.i < 0).map((s) => ({ notRead: s.stop })),
  ];
}
