/**
 * Test-only: reads a rendered screen as assistive tech would and lists what fails the rules of
 * docs/design/accessibility.md that code can check. The G3 device audit stays the real check.
 *
 * - `role`, `label`: a control without one; the text inside it counts as its label (§3.1).
 * - `size`: a control whose set height and hitSlop come to less than 48 (2.5.8).
 * - `money`, `month`: a "₹" amount in digits or a short month in what is read out, where §4 asks for words.
 * - `cut`: text that is limited to a number of lines, or that doesn't grow (1.4.4, §7).
 * - `hidden`: an element hidden from one screen reader but not the other.
 * - `nested`: a control inside an element that is read as one, which VoiceOver never reaches.
 */
import { touchTarget } from '@paisaroll/design-tokens';
import { screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet, type ViewStyle } from 'react-native';

type Node = NonNullable<typeof screen.root>;
type Props = Record<string, unknown> & { accessibilityState?: { disabled?: boolean } };

const MONTH = /\b(?:Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b/;

const styleOf = (n: Node) => (StyleSheet.flatten(n.props.style as ViewStyle) ?? {}) as ViewStyle;
const px = (v: unknown) => (typeof v === 'number' ? v : 0);

/** Hidden with everything in it, for iOS and for Android. */
const hiddenIos = (p: Props) => p.accessibilityElementsHidden === true || p['aria-hidden'] === true;
const hiddenAndroid = (p: Props) =>
  p.importantForAccessibility === 'no-hide-descendants' || p['aria-hidden'] === true;

function words(n: Node): string {
  return n.children.map((c) => (typeof c === 'string' ? c : words(c))).join('');
}

/** The set height with its hitSlop, or null when the content decides it. */
function height(n: Node): number | null {
  const s = styleOf(n);
  const set = Math.max(px(s.height), px(s.minHeight));
  if (!set) return null;
  const slop = n.props.hitSlop as number | { top?: number; bottom?: number } | null | undefined;
  const extra = typeof slop === 'number' ? 2 * slop : px(slop?.top) + px(slop?.bottom);
  return set + extra;
}

/** Findings under `root` (the whole screen by default), as `rule: what is read or its test ID`. */
export function auditA11y(root: Node | null = screen.root): string[] {
  const found = new Set<string>();
  const say = (rule: string, n: Node, text = '') =>
    found.add(`${rule}: ${text || String(n.props.testID ?? n.type)}`);

  const heard = (n: Node, text: string) => {
    if (/₹\s?\d/.test(text)) say('money', n, text);
    if (MONTH.test(text)) say('month', n, text);
  };

  const walk = (n: Node, grouped: boolean, inOne = false) => {
    const p = n.props as Props;
    if (!grouped && hiddenIos(p) !== hiddenAndroid(p)) say('hidden', n);
    if (hiddenIos(p) || hiddenAndroid(p)) return;
    const style = styleOf(n);
    if (style.display === 'none') return;
    const label = (p.accessibilityLabel ?? p['aria-label']) as string | undefined;
    const isText = n.type === 'Text';
    if (isText && (p.numberOfLines || p.allowFontScaling === false || p.maxFontSizeMultiplier))
      say('cut', n, words(n));

    const input = n.type === 'TextInput';
    const named = !!(p.accessibilityRole ?? p.role);
    // A disabled row with no role is read-only: words, not a control.
    const off = p.accessibilityState?.disabled === true && !named;
    const control = input || (p.accessible !== false && typeof p.onClick === 'function' && !off);
    if (control && inOne) say('nested', n);
    if (control && !grouped) {
      if (!input && !named) say('role', n);
      const name = label || (input ? '' : words(n));
      if (!name) say('label', n);
      if (!input && (height(n) ?? touchTarget) < touchTarget) say('size', n, name);
    }
    const spoken = !grouped && p.accessible !== false;
    if (spoken && label) heard(n, label);
    else if (spoken && isText) heard(n, words(n));
    const value = (p.accessibilityValue as { text?: string } | undefined)?.text;
    if (spoken && value) heard(n, value);
    if (spoken && p.accessibilityHint) heard(n, String(p.accessibilityHint));
    // Text inside text is part of it; a labelled group is read by its label alone.
    const group = grouped || isText || (p.accessible === true && !!label);
    const one = inOne || p.accessible === true;
    for (const c of n.children) if (typeof c !== 'string') walk(c, group, one);
  };
  if (root) walk(root, false);
  return [...found];
}

/** `ids` in the order a screen reader comes to them (§6); one that isn't there is left out. */
export function readingOrder(ids: readonly string[]): string[] {
  const seen: string[] = [];
  const walk = (n: Node) => {
    const id = n.props.testID as string | undefined;
    if (id && ids.includes(id) && !seen.includes(id)) seen.push(id);
    for (const c of n.children) if (typeof c !== 'string') walk(c);
  };
  if (screen.root) walk(screen.root);
  return seen;
}

/** Turns the phone on its side at 200% text (1.3.4); call what it returns to turn it back. */
export function turnOnItsSide(): () => void {
  const upright = Dimensions.get('window');
  const side = { width: 740, height: 360, scale: 2, fontScale: 2 };
  Dimensions.set({ window: side, screen: side });
  return () => Dimensions.set({ window: upright, screen: upright });
}

/** Whether `id` can be scrolled to, so a short window doesn't cut it off. */
export function canScrollTo(id: string): boolean {
  for (let n: Node | null = screen.getByTestId(id); n; n = n.parent)
    if (n.type === 'RCTScrollView') return true;
  return false;
}
