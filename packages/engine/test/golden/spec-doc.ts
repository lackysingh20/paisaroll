/** Reads tables out of docs/engineering/engine-spec.md, so a test compares the code with the spec itself. */
import { readFileSync } from 'node:fs';
import { rupees, type Paise } from '../../src/money';

export const SPEC = readFileSync(
  new URL('../../../../docs/engineering/engine-spec.md', import.meta.url),
  'utf8',
);

export interface SpecTable {
  /** "3.4#1": the section's number, then the table's place in it. */
  id: string;
  head: string[];
  rows: string[][];
}

/** Bold and code marks off, so "**Below**" and "`rookie`" read as plain text. */
const cells = (line: string): string[] =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.replace(/\*\*|`/g, '').trim());

export const TABLES: SpecTable[] = (() => {
  const out: SpecTable[] = [];
  let section = '';
  let open: SpecTable | null = null;
  for (const line of SPEC.split('\n')) {
    const heading = /^#{2,3} (\d+(?:\.\d+)?)/.exec(line);
    if (heading) section = heading[1]!;
    if (!line.startsWith('|')) open = null;
    else if (open === null) {
      const nth = out.filter((t) => t.id.startsWith(`${section}#`)).length + 1;
      open = { id: `${section}#${nth}`, head: cells(line), rows: [] };
      out.push(open);
    } else if (!/^\|[\s:|-]+\|$/.test(line.trim())) open.rows.push(cells(line));
  }
  return out;
})();

export function table(id: string): SpecTable {
  const t = TABLES.find((x) => x.id === id);
  if (!t) throw new Error(`engine-spec has no table §${id}`);
  return t;
}

/** The first number in a cell, with its sign: "₹3,60,000" → 360000, "15%" → 15. */
export function num(cell: string): number {
  const m = /[−-]?\s?₹?\d[\d,]*(?:\.\d+)?/.exec(cell);
  if (!m) throw new Error(`no number in "${cell}"`);
  return Number(m[0].replace(/[₹,\s]/g, '').replace('−', '-'));
}
export const money = (cell: string): Paise => rupees(num(cell));
/** Every "₹1,23,456" in a cell. */
export const allMoney = (cell: string): Paise[] =>
  [...cell.matchAll(/₹\d[\d,]*(?:\.\d+)?/g)].map((m) => money(m[0]));
