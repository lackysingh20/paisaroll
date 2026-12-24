/** Proves the components sweep. `node --test 'e2e/sweeps/*.test.mjs'`. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { compare, exportedComponents, propsOf, table } from './components-doc.mjs';

test('components are the capitalised value exports, not types, hooks or constants', () => {
  assert.deepEqual(
    exportedComponents(`
      export { Button, type ButtonProps } from './Button';
      export { showToast, ToastHost, TOAST_MS } from './Toast';
      export { useTheme } from './theme';
    `),
    [
      { name: 'Button', file: 'Button' },
      { name: 'ToastHost', file: 'Toast' },
    ],
  );
});

test('props from an interface: optional ones, words, defaults and what it extends', () => {
  const src = `
    export type Variant = 'primary' | 'text';
    export interface ButtonProps extends Omit<PressableProps, 'style'> {
      /** What it says. */
      label: string;
      variant?: Variant; // how it looks
      size: 16 | 20;
    }
    export function Button({ label, variant = 'primary', size, ...rest }: ButtonProps) {
      return null;
    }`;
  assert.equal(
    propsOf(src, 'Button'),
    "`label`, `variant?` (`primary` · `text`; default `primary`), `size` (`16` · `20`), + `Omit<PressableProps, 'style'>`",
  );
});

test('props written in place, a generic component, and none at all', () => {
  assert.equal(
    propsOf('export function A({ on }: { on?: boolean }) { return null; }', 'A'),
    '`on?`',
  );
  assert.equal(
    propsOf(
      `interface P<T> { value: T | null; pick: 'a' | null }
       export function B<T>({ value }: P<T>) { return null; }`,
      'B',
    ),
    '`value`, `pick`',
  );
  assert.equal(propsOf('export function C() { return null; }', 'C'), 'none');
  assert.equal(propsOf('export const D = createContext(null);', 'D'), null);
});

test('a default for an inherited prop is listed', () => {
  const src = `
    interface P extends Pick<TextProps, 'color'> { text: string }
    export function S({ text, color = 'ink' }: P) { return null; }`;
  assert.equal(propsOf(src, 'S'), "`text`, `color?` (default `ink`), + `Pick<TextProps, 'color'>`");
});

test('only the table under 0.7 is read', () => {
  const doc = [
    '### 0.6 Before',
    '| `Old` | §1 | `x` |',
    '### 0.7 As built',
    '| Component | Section | Props |',
    '|---|---|---|',
    "| `Button` | §1 | `label`, + `Omit<P, 'a' \\| 'b'>` |",
    '',
    '---',
    '| `Later` | §1 | `x` |',
  ].join('\n');
  assert.deepEqual([...table(doc)], [['Button', "`label`, + `Omit<P, 'a' \\| 'b'>`"]]);
});

test('a prop that changed, a component left out and one that is gone are findings', () => {
  const built = new Map([
    ['Button', '`label`, `size?`'],
    ['Card', '`variant?`'],
    ['Icon', '`name`'],
  ]);
  const documented = new Map([
    ['Button', '`label`'],
    ['Icon', '`name`'],
    ['Bridge', '`stage`'],
  ]);
  const found = compare(built, documented);
  assert.equal(found.length, 3);
  assert.match(found[0], /^Button: the table says/);
  assert.match(found[1], /^Card: not in the table/);
  assert.match(found[2], /^Bridge: in the table/);
});
