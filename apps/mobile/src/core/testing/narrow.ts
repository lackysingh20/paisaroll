/**
 * Test-only: lays a rendered screen out roughly as a phone would and lists what doesn't fit its
 * window. Jest has no layout engine, so this does Yoga's flexbox (React Native's defaults: columns,
 * stretch, no shrinking) over the rendered styles, with the app font's letters.
 * It finds rows wider than the screen; it is no substitute for looking at a device.
 *
 * - `wide`: something runs past the side of what holds it, so part of it can't be seen or tapped.
 * - `tall`: something runs past the bottom of what holds it, where nothing scrolls.
 * - `amount`: a "₹" amount wider than the room it has, so it breaks in the middle of the number. A long
 *   word that breaks is still all there, so it isn't listed. Nor are amounts at large text, where the
 *   biggest ones don't fit a card at any phone's width (docs/qa/accessibility-audit.md, owner questions).
 */
import { screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

type Node = NonNullable<typeof screen.root>;
type Style = Record<string, unknown>;

/** Jest's scroll view leaves out the style React Native's own has, and what its content is given. */
const SCROLLS: Style = { flexGrow: 1, flexShrink: 1 };
const flat = (style: unknown) => (StyleSheet.flatten(style as never) ?? {}) as Style;
function styleOf(n: Node): Style {
  if (n.type === 'RCTScrollView') return { ...SCROLLS, ...flat(n.props.style) };
  const over = n.parent;
  if (over?.type !== 'RCTScrollView' || n.type !== 'View') return flat(n.props.style);
  return {
    ...(over.props.horizontal ? { flexDirection: 'row' } : null),
    ...flat(over.props.contentContainerStyle),
  };
}
const kids = (n: Node) => n.children.filter((c): c is Node => typeof c !== 'string');
const words = (n: Node): string =>
  n.children.map((c) => (typeof c === 'string' ? c : words(c))).join('');
/** A length in dp; a share of `of` when it is a percentage. */
function size(v: unknown, of: number): number | undefined {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && v.endsWith('%')) return (parseFloat(v) / 100) * of;
  return undefined;
}
const num = (...vs: unknown[]) => (vs.find((v) => typeof v === 'number') as number) ?? 0;
type Side = 'Left' | 'Right' | 'Top' | 'Bottom';
function edge(s: Style, what: 'padding' | 'margin', side: Side): number {
  const across = side === 'Left' || side === 'Right';
  const logical = side === 'Left' ? 'Start' : side === 'Right' ? 'End' : side;
  return num(
    s[what + side],
    s[what + logical],
    s[what + (across ? 'Horizontal' : 'Vertical')],
    s[what],
  );
}
const border = (s: Style, side: Side) => num(s[`border${side}Width`], s.borderWidth);
const inside = (s: Style, a: Side, b: Side) =>
  edge(s, 'padding', a) + edge(s, 'padding', b) + border(s, a) + border(s, b);
const outside = (s: Style, a: Side, b: Side) => edge(s, 'margin', a) + edge(s, 'margin', b);

/** The icon font's glyphs are in Unicode's private use area. */
const ICON = /^[\uE000-\uF8FF]$|^[\u{F0000}-\u{10FFFF}]$/u;

/** About how wide a letter is, in ems (Plus Jakarta Sans SemiBold; figures are tabular). */
function letter(c: string): number {
  if (/\s/.test(c)) return 0.17;
  if (/[.,'’:;|!iljI·]/.test(c)) return 0.3;
  if (/[frtJ()\-]/.test(c)) return 0.42;
  if (/[mwMW…—%@]/.test(c)) return 0.9;
  if (/[A-Z₹&]/.test(c)) return 0.7;
  return 0.62;
}
const wide = (text: string, px: number) => [...text].reduce((sum, c) => sum + letter(c), 0) * px;

/** PROPOSED: a scrolling part shorter than a control and its margins is no use. */
const LEAST = 96;

interface Size {
  w: number;
  h: number;
}

export function whatDoesntFit(): string[] {
  return layOut().found;
}

/** What doesn't fit, and the size each element that was laid out came to, in dp. */
export function layOut(): { found: string[]; sizes: ReadonlyMap<Node, Size> } {
  const sizes = new Map<Node, Size>();
  const { width: W, height: H, fontScale } = Dimensions.get('window');
  const found = new Set<string>();
  const name = (n: Node) => {
    const own = (n.props.testID as string | undefined) ?? words(n).slice(0, 60);
    let up: Node | null = n;
    while (up && !up.props.testID) up = up.parent;
    return own === up?.props.testID ? own : `${own} in ${String(up?.props.testID)}`;
  };

  const isText = (n: Node) => n.type === 'Text' || n.type === 'TextInput';
  const font = (n: Node) => num(styleOf(n).fontSize, 14) * fontScale;
  const textOf = (n: Node) =>
    n.type === 'TextInput' ? String(n.props.value ?? n.props.placeholder ?? '') : words(n);
  const flow = (n: Node) =>
    kids(n).filter((c) => {
      const s = styleOf(c);
      return s.position !== 'absolute' && s.display !== 'none' && !/Modal/.test(c.type);
    });
  const isRow = (s: Style) => String(s.flexDirection).startsWith('row');
  const gap = (s: Style, along: 'row' | 'column') =>
    num(along === 'row' ? s.columnGap : s.rowGap, s.gap);
  const clamp = (v: number, s: Style, of: number) =>
    Math.max(size(s.minWidth, of) ?? 0, Math.min(size(s.maxWidth, of) ?? Infinity, v));

  /** The width it would take with all the room it wants. */
  function wants(n: Node, of: number): number {
    const s = styleOf(n);
    const set = size(s.width, of);
    if (set !== undefined) return clamp(set, s, of);
    const pad = inside(s, 'Left', 'Right');
    if (isText(n)) {
      const lines = textOf(n).split('\n');
      return clamp(Math.max(...lines.map((l) => wide(l, font(n)))) + pad, s, of);
    }
    const each = flow(n).map((c) => wants(c, of) + outside(styleOf(c), 'Left', 'Right'));
    const content = isRow(s)
      ? each.reduce((a, b) => a + b, 0) + gap(s, 'row') * Math.max(0, each.length - 1)
      : Math.max(0, ...each);
    return clamp(content + pad, s, of);
  }

  function text(n: Node, w: number): number {
    const s = styleOf(n);
    // An icon: one glyph in its own box.
    if (ICON.test(textOf(n))) return 0;
    const px = font(n);
    const line = num(s.lineHeight, num(s.fontSize, 14) * 1.2) * fontScale;
    if (n.type === 'TextInput') return line;
    let lines = 0;
    for (const paragraph of textOf(n).split('\n')) {
      let used = 0;
      lines += 1;
      for (const word of paragraph.split(/(?<=[\s-])/)) {
        const long = wide(word.trimEnd(), px);
        if (fontScale === 1 && long > w + 0.5 && /₹\d/.test(word)) found.add(`amount: ${name(n)}`);
        if (used && used + long > w) {
          lines += 1;
          used = 0;
        }
        used += wide(word, px);
      }
    }
    return lines * line;
  }

  /** Lays `n` out `w` wide, and `h` high where that is set from outside. Its height. */
  function lay(n: Node, w: number, h: number | null): number {
    const high = layIn(n, w, h);
    sizes.set(n, { w, h: high });
    return high;
  }

  function layIn(n: Node, w: number, h: number | null): number {
    const s = styleOf(n);
    if (n.props['aria-hidden'] === true && /RNSScreen/.test(n.type)) return h ?? 0;
    const inW = w - inside(s, 'Left', 'Right');
    const padH = inside(s, 'Top', 'Bottom');
    const setH = typeof s.height === 'number' ? s.height : (h ?? undefined);

    for (const c of kids(n)) {
      const cs = styleOf(c);
      if (/Modal/.test(c.type)) lay(c, W, H);
      // Only what fills its parent; anything else absolute is drawn over the layout on purpose.
      else if (
        cs.position === 'absolute' &&
        ((cs.left === 0 && cs.right === 0) || cs.width === '100%')
      )
        lay(
          c,
          w,
          (cs.top === 0 && cs.bottom === 0) || cs.height === '100%' ? (setH ?? null) : null,
        );
    }

    let content: number;
    if (isText(n)) content = text(n, inW);
    else if (n.type === 'RCTScrollView') {
      const across = n.props.horizontal === true;
      for (const c of flow(n)) lay(c, across ? Math.max(inW, wants(c, inW)) : inW, null);
      if (setH !== undefined) return setH;
      return kids(n).reduce((sum, c) => sum + lay(c, across ? wants(c, inW) : inW, null), padH);
    } else if (isRow(s)) content = row(n, s, inW, setH === undefined ? null : setH - padH);
    else content = column(n, s, inW, setH === undefined ? null : setH - padH);

    const ratio = typeof s.aspectRatio === 'number' ? w / s.aspectRatio : 0;
    const high = Math.max(content + padH, ratio, num(s.minHeight));
    if (setH === undefined) return Math.min(high, num(s.maxHeight) || Infinity);
    if (content + padH > setH + 1 && flow(n).length + (isText(n) ? 1 : 0) > 0)
      found.add(`tall: ${name(n)}`);
    return setH;
  }

  const stretches = (s: Style, parent: Style) => {
    const align = s.alignSelf && s.alignSelf !== 'auto' ? s.alignSelf : parent.alignItems;
    return align === undefined || align === 'stretch';
  };
  const grows = (s: Style) =>
    num(s.flexGrow, typeof s.flex === 'number' && s.flex > 0 ? s.flex : 0);
  const shrinks = (s: Style) => num(s.flexShrink, typeof s.flex === 'number' && s.flex > 0 ? 1 : 0);

  function column(n: Node, s: Style, inW: number, inH: number | null): number {
    const children = flow(n);
    let used = gap(s, 'column') * Math.max(0, children.length - 1);
    const later: [Node, number][] = [];
    for (const c of children) {
      const cs = styleOf(c);
      const room = inW - outside(cs, 'Left', 'Right');
      const set = size(cs.width, inW);
      const cw = clamp(set ?? (stretches(cs, s) ? room : Math.min(wants(c, inW), room)), cs, inW);
      if (cw > room + 0.5) found.add(`wide: ${name(c)}`);
      used += outside(cs, 'Top', 'Bottom');
      if (inH !== null && shrinks(cs) > 0) later.push([c, cw]);
      else {
        const high = lay(c, cw, null);
        // A sheet: its content scrolls once it is as high as it may be.
        const most = inH === null ? undefined : size(cs.maxHeight, inH);
        used += most !== undefined && high > most ? lay(c, cw, most) : high;
      }
    }
    if (inH === null) return used;
    const left = Math.max(0, inH - used);
    for (const [c, cw] of later) lay(c, cw, left / later.length);
    if (later.length && left < LEAST) found.add(`tall: ${name(n)}`);
    return used;
  }

  function row(n: Node, s: Style, inW: number, inH: number | null): number {
    const between = gap(s, 'row');
    const items = flow(n).map((c) => {
      const cs = styleOf(c);
      const basis =
        size(cs.width, inW) ??
        size(cs.flexBasis, inW) ??
        (typeof cs.flex === 'number' && cs.flex > 0 ? 0 : Math.min(wants(c, inW), inW));
      return { c, cs, w: clamp(basis, cs, inW), margin: outside(cs, 'Left', 'Right') };
    });
    const lines: (typeof items)[] = [[]];
    let at = 0;
    for (const item of items) {
      const last = lines[lines.length - 1]!;
      const need = item.w + item.margin + (last.length ? between : 0);
      if (s.flexWrap === 'wrap' && last.length && at + need > inW + 0.5) {
        lines.push([item]);
        at = item.w + item.margin;
      } else {
        last.push(item);
        at += need;
      }
    }
    let high = gap(s, 'column') * (lines.length - 1);
    for (const line of lines) {
      const sum = line.reduce((a, i) => a + i.w + i.margin, between * (line.length - 1));
      const free = inW - sum;
      const share = (of: (i: (typeof line)[number]) => number) =>
        line.reduce((a, i) => a + of(i), 0);
      if (free > 0) {
        const total = share((i) => grows(i.cs));
        if (total) for (const i of line) i.w += (free * grows(i.cs)) / total;
      } else if (free < -0.5) {
        const total = share((i) => shrinks(i.cs) * i.w);
        if (total) for (const i of line) i.w += (free * shrinks(i.cs) * i.w) / total;
        for (const i of line) i.w = clamp(Math.max(0, i.w), i.cs, inW);
        if (share((i) => i.w + i.margin) + between * (line.length - 1) > inW + 0.5)
          found.add(`wide: ${name(n)}`);
      }
      const heights = line.map(
        (i) =>
          lay(i.c, i.w, lines.length === 1 && stretches(i.cs, s) ? inH : null) +
          outside(i.cs, 'Top', 'Bottom'),
      );
      const tallest = Math.max(0, ...heights);
      for (const { c, cs, w } of line)
        if (stretches(cs, s) && cs.height === undefined)
          sizes.set(c, { w, h: Math.max(sizes.get(c)!.h, tallest - outside(cs, 'Top', 'Bottom')) });
      high += tallest;
    }
    return high;
  }

  if (screen.root) lay(screen.root, W, H);
  return { found: [...found], sizes };
}

/** The narrowest windows (accessibility.md §7; WCAG 1.4.10), as `describe.each` rows. */
export const NARROW = [
  ['a 320 × 568 phone', { height: 568, fontScale: 1 }],
  ['half of its screen, at 200% text', { height: 284, fontScale: 2 }],
] as const;

/** Opens the app in a 320-wide window; call what it returns to put the old one back. */
export function squeeze(size: { height: number; fontScale: number }): () => void {
  const before = Dimensions.get('window');
  const window = { width: 320, scale: 2, ...size };
  Dimensions.set({ window, screen: window });
  return () => Dimensions.set({ window: before, screen: before });
}
