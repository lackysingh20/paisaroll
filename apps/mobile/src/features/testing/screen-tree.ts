/**
 * Test-only: what a screen shows, as an outline a reviewer can read (screen-snapshots tests). One
 * line for each test ID, control and text, indented by what holds it; no styles, and nothing that a
 * reader of the screen wouldn't meet: other tabs and the screens underneath are left out, and so are
 * icons, which are glyphs of a font.
 */
import { screen } from '@testing-library/react-native';
import { StyleSheet, type TextStyle } from 'react-native';

type Node = ReturnType<typeof screen.getByTestId>;

/** Underneath the open screen, or on another tab. */
const behind = ({ type, props }: Node) =>
  (type === 'RNSScreen' && props['aria-hidden'] === true) ||
  (/^RNSTabsScreen/.test(type) && props.pointerEvents === 'none');

const isIcon = (style: unknown) =>
  !!StyleSheet.flatten(style as TextStyle)?.fontFamily?.startsWith('MaterialSymbols');

/** The fixtures' own IDs start alike; any other is new in each run. */
const steady = (text: string) =>
  text.replace(/\b(?!0193a1b2)[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/g, '<id>');

/** A Text's words, with those of the Texts inside it. */
const wordsOf = (node: Node): string =>
  node.children
    .map((c) => (typeof c === 'string' ? c : isIcon(c.props.style) ? '' : wordsOf(c)))
    .join('');

function describeNode({ props }: Node): string {
  const { testID, accessibilityRole, role, accessibilityLabel, accessibilityState } = props as {
    testID?: string;
    accessibilityRole?: string;
    role?: string;
    accessibilityLabel?: string;
    accessibilityState?: Record<string, unknown>;
  };
  const state = Object.entries(accessibilityState ?? {})
    .filter(([, on]) => on === true || on === 'mixed')
    .map(([name]) => name);
  return [
    testID && `#${testID}`,
    accessibilityRole ?? role,
    accessibilityLabel && `(${accessibilityLabel})`,
    state.length > 0 && `[${state.join(' ')}]`,
  ]
    .filter(Boolean)
    .join(' ');
}

export function screenTree(): string {
  const lines: string[] = [];
  const walk = (node: Node, depth: number) => {
    if (behind(node)) return;
    if (node.type === 'Text' && isIcon(node.props.style)) return;
    const words = node.type === 'Text' ? wordsOf(node).replace(/\s+/g, ' ').trim() : '';
    const line = [describeNode(node), words && JSON.stringify(words)].filter(Boolean).join(' ');
    const value = node.type === 'TextInput' ? node.props.value : undefined;
    const full = typeof value === 'string' ? `${line} = ${JSON.stringify(value)}` : line;
    if (full) lines.push('  '.repeat(depth) + full);
    for (const child of node.children)
      if (typeof child !== 'string' && !(node.type === 'Text' && child.type === 'Text'))
        walk(child, full ? depth + 1 : depth);
  };
  if (screen.root) walk(screen.root, 0);
  return steady(lines.join('\n'));
}
