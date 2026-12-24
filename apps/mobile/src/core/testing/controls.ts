/**
 * Test-only: every control of the open screen as a screen reader meets it (accessibility.md §3.1),
 * one line each: `role: label = value [states] {actions} · hint`. Other tabs and the screens
 * underneath are left out, as is what is hidden from screen readers.
 */
import { screen } from '@testing-library/react-native';

type Node = NonNullable<typeof screen.root>;
interface Props {
  accessible?: boolean;
  accessibilityRole?: string;
  role?: string;
  accessibilityLabel?: string;
  'aria-label'?: string;
  accessibilityState?: Record<string, unknown>;
  accessibilityValue?: { text?: string };
  accessibilityHint?: string;
  accessibilityActions?: { name: string; label?: string }[];
  accessibilityElementsHidden?: boolean;
  importantForAccessibility?: string;
  'aria-hidden'?: boolean;
  onClick?: unknown;
  value?: unknown;
  editable?: boolean;
}

/** Roles of something a member acts on; the others describe what is read. */
export const CONTROL_ROLES = [
  'button',
  'link',
  'radio',
  'checkbox',
  'switch',
  'adjustable',
  'tab',
] as const;

const hidden = ({ type, props }: Node) => {
  const p = props as Props & { pointerEvents?: string };
  return (
    p['aria-hidden'] === true ||
    p.accessibilityElementsHidden === true ||
    p.importantForAccessibility === 'no-hide-descendants' ||
    (/^RNSTabsScreen/.test(type) && p.pointerEvents === 'none')
  );
};

const wordsOf = (n: Node): string =>
  hidden(n)
    ? ''
    : n.type === 'Text' && (n.props as Props).accessibilityLabel
      ? (n.props as Props).accessibilityLabel!
      : n.children
          .map((c) => (typeof c === 'string' ? c : wordsOf(c)))
          .filter(Boolean)
          .join(n.type === 'Text' ? '' : ', ');

function line(n: Node): string {
  const p = n.props as Props;
  const input = n.type === 'TextInput';
  const label = p.accessibilityLabel ?? p['aria-label'] ?? (input ? '' : wordsOf(n));
  const states = Object.entries(p.accessibilityState ?? {})
    .filter(([name, on]) => on === true || (name === 'expanded' && on === false))
    .map(([name, on]) => (on ? name : 'collapsed'));
  if (input && p.editable === false && !states.includes('disabled')) states.push('disabled');
  const value = p.accessibilityValue?.text ?? (input && p.value ? String(p.value) : '');
  const actions = (p.accessibilityActions ?? []).map((a) => a.label ?? a.name);
  return [
    `${input ? 'field' : (p.accessibilityRole ?? p.role ?? 'NO ROLE')}: ${label || 'NO LABEL'}`,
    value && `= ${value}`,
    states.length > 0 && `[${states.join(' ')}]`,
    actions.length > 0 && `{${actions.join(', ')}}`,
    p.accessibilityHint && `· ${p.accessibilityHint}`,
  ]
    .filter(Boolean)
    .join(' ');
}

export function controls(root: Node | null = screen.root): string[] {
  const found: string[] = [];
  const walk = (n: Node) => {
    if (hidden(n)) return;
    const p = n.props as Props;
    const role = p.accessibilityRole ?? p.role;
    if (
      n.type === 'TextInput' ||
      // Disabled with no role is a row to read, not a control (as in a11y-audit.ts).
      (p.accessible !== false &&
        typeof p.onClick === 'function' &&
        !(p.accessibilityState?.disabled === true && !role)) ||
      (CONTROL_ROLES as readonly string[]).includes(role ?? '')
    )
      found.push(line(n));
    for (const c of n.children) if (typeof c !== 'string') walk(c);
  };
  if (root) walk(root);
  return found;
}
