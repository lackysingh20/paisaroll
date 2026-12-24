/**
 * Every colour pair the app draws meets its minimum in both themes (WCAG 1.4.3, 1.4.11;
 * brand-and-tokens.md §3.6). The tokens' own list is tested in packages/design-tokens; this adds the
 * pairs that list lacks (conflict-log 107, M14) and fails when a story draws text in a new one.
 */
import {
  colors,
  contrastRatio,
  declaredPairs,
  minimumRatio,
  type ColorPair,
  type ColorScheme,
  type SizeClass,
} from '@paisaroll/design-tokens';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet, type TextStyle } from 'react-native';

import { ThemeProvider } from '../src';
import type { Story } from '../stories/csf';

// packages/ui has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): { readdirSync(path: string): string[] };
declare function require(id: string): Record<string, unknown>;
declare const __dirname: string;
const { readdirSync } = require('node:fs');

const EXTRA: readonly ColorPair[] = [
  // Text.
  { fg: 'success', bg: 'tint', size: 'normal' }, // Income on a pressed EntryRow
  { fg: 'text.2', bg: 'tint.pressed', size: 'normal' }, // "+20 pending" on a pressed pill
  // Icons, borders and chart marks.
  { fg: 'primary.light', bg: 'bg', size: 'nonText' }, // Money rings already passed
  { fg: 'primary.light', bg: 'surface.cool', size: 'nonText' },
  { fg: 'primary.light', bg: 'tint', size: 'nonText' },
  { fg: 'border.control', bg: 'tint', size: 'nonText' }, // Chip or secondary Button while pressed
  { fg: 'text.3', bg: 'bg', size: 'nonText' }, // Chevrons, dashes
  { fg: 'text.3', bg: 'tint', size: 'nonText' }, // Dot on a light heatmap day
  { fg: 'text.2', bg: 'tint.pressed', size: 'nonText' }, // Syncing clock on a pressed pill
  { fg: 'primary', bg: 'tint.pressed', size: 'nonText' }, // Coin and flame on a pressed pill
  { fg: 'primary', bg: 'surface.lavender', size: 'nonText' }, // Snowflake in the streak strip
  { fg: 'text.2', bg: 'surface.lavender', size: 'nonText' }, // Bar on a medium heatmap day
  { fg: 'accent.onInverse', bg: 'surface.inverse', size: 'nonText' }, // Chip outline, focus ring
  { fg: 'onPrimary', bg: 'primary.light', size: 'nonText' }, // Leaf on the coin
  { fg: 'ink', bg: 'tint', size: 'nonText' }, // Milestone ticks, "today" outline
  { fg: 'ink', bg: 'bg', size: 'nonText' },
  { fg: 'error', bg: 'bg', size: 'nonText' }, // Error border and icon
  { fg: 'error', bg: 'surface.cool', size: 'nonText' },
];

/**
 * `SegmentedControl` draws the chosen label on its `primary` pill, which is a sibling, so the tree
 * says `tint`.
 */
const ON_A_PILL = ['SegmentedControl.stories.tsx', 'onPrimary', 'tint'] as const;

const SCHEMES: ColorScheme[] = ['light', 'dark'];

type Node = NonNullable<typeof screen.root>;

interface Drawn {
  fg: string;
  bg: string;
  size: SizeClass;
}

/** The text and icons under `root`, each with the fill behind it, as the theme's values. */
function drawnText(root: Node, screenColour: string): Drawn[] {
  const found: Drawn[] = [];
  const walk = (n: Node, under: string) => {
    const style = (StyleSheet.flatten(n.props.style as TextStyle) ?? {}) as TextStyle;
    // Disabled controls are drawn at part strength and are exempt.
    if (typeof style.opacity === 'number' && style.opacity < 1) return;
    const fill = style.backgroundColor;
    const bg = typeof fill === 'string' && fill !== 'transparent' ? fill : under;
    if (n.type === 'Text' && style.color && n.children.some((c) => typeof c === 'string')) {
      const icon = style.fontFamily?.startsWith('MaterialSymbols');
      const size = icon ? 'nonText' : (style.fontSize ?? 0) >= 22 ? 'large' : 'normal';
      found.push({ fg: String(style.color), bg, size });
    }
    for (const c of n.children) if (typeof c !== 'string') walk(c, bg);
  };
  walk(root, screenColour);
  return found;
}

const files = (dir: string) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.stories.tsx'))
    .map((f) => `${dir}/${f}`);
const STORIES = `${__dirname}/../stories`;

describe.each(SCHEMES)('%s', (scheme) => {
  const c = colors[scheme];

  it.each(EXTRA.map((p) => [`${p.fg} on ${p.bg} (${p.size})`, p] as const))(
    '%s',
    (_, { fg, bg, size }) => {
      expect(contrastRatio(c[fg], c[bg])).toBeGreaterThanOrEqual(minimumRatio[size]);
    },
  );

  it('every story draws its text in declared pairs', async () => {
    const pairs = [...declaredPairs, ...EXTRA];
    const declared = (d: Drawn) =>
      pairs.some(
        (p) => c[p.fg] === d.fg && c[p.bg] === d.bg && minimumRatio[p.size] >= minimumRatio[d.size],
      );
    const undeclared: string[] = [];
    for (const file of [...files(STORIES), ...files(`${STORIES}/heroes`)]) {
      for (const [name, story] of Object.entries(require(file)) as [string, Story][]) {
        if (name === 'default') continue;
        if (story.parameters?.scheme && story.parameters.scheme !== scheme) continue;
        const { unmount } = await render(
          <ThemeProvider scheme={scheme}>{story.render()}</ThemeProvider>,
        );
        const inFile = file.split('/').at(-1)!;
        for (const d of screen.root ? drawnText(screen.root, c.bg) : []) {
          const [where, fg, bg] = ON_A_PILL;
          if (inFile === where && d.fg === c[fg] && d.bg === c[bg]) continue;
          if (!declared(d)) undeclared.push(`${inFile} ${name}: ${d.fg} on ${d.bg}, ${d.size}`);
        }
        await unmount();
      }
    }
    expect(undeclared).toEqual([]);
  });
});
