/** Test-only: a column of the screen tables in docs/product/screens.md, by screen ID. */

// The app has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): { readFileSync(path: string, encoding: 'utf8'): string };
declare const __dirname: string;
const { readFileSync } = require('node:fs');

export function screensColumn(name: string): Record<string, string> {
  const doc = readFileSync(`${__dirname}/../../../../../docs/product/screens.md`, 'utf8');
  const out: Record<string, string> = {};
  for (const section of doc.split(/^## /m)) {
    const lines = section.split('\n').filter((l) => l.startsWith('|'));
    const cells = (line: string) => line.split(/(?<!\\)\|/).map((c) => c.trim());
    const at = lines[0] ? cells(lines[0]).indexOf(name) : -1;
    if (at < 0) continue;
    for (const line of lines.slice(2)) {
      const row = cells(line);
      if (row[1]!.startsWith('P-')) out[row[1]!] = row[at]!;
    }
  }
  return out;
}

/** The parts of a cell: "P-A · P-B (new) · back" → three. */
export const partsOf = (cell: string): string[] =>
  cell
    .split(' · ')
    .map((s) => s.trim())
    .filter((s) => s && s !== '—');

/** The source of another test file, to check that a test is there by its title. */
export const testFile = (path: string): string =>
  readFileSync(`${__dirname}/../../${path}`, 'utf8');

/** Rows of the doc that aren't built. */
export const NOT_BUILT = ['P-RootWarning', 'P-Plus', 'P-PlusActive'];
