import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOGUE, PUSH_COPY, type Kind } from '../../src/modules/notifications/catalogue';

/**
 * The words and links the api sends are the ones in docs/product/notifications.md §2 and §3, read
 * from the document itself. e2e/sweeps/copy-words.mjs reads the same strings for shame, false
 * urgency and comparisons (copy-style §6).
 */
const doc = readFileSync(
  new URL('../../../../docs/product/notifications.md', import.meta.url),
  'utf8',
);
/** A catalogue row's cells, found by the id it starts with. */
const rowOf = (kind: Kind) =>
  doc
    .split('\n')
    .find((l) => l.startsWith(`| ${kind} `) && l.includes('paisaroll://'))!
    .split('|')
    .slice(1, -1)
    .map((c) => c.trim());
const quoted = (text: string) => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
/** The same link, whatever its placeholder is called. */
const link = (url: string) => url.replace(/\{\w+\}/g, '{}');

/** N05 is an SMS: its text is a DLT template, not in the repo. */
const pushes = (Object.keys(CATALOGUE) as Kind[]).filter((k) => k !== 'N05');
/** §3's merged salary-day push, and the 100% line in N15's own row. */
const merged = doc.slice(doc.indexOf('## 3. Salary-day merge rule'), doc.indexOf('## 4. '));

describe('push words and links are the document’s', () => {
  it('every push has words', () => {
    expect(Object.keys(PUSH_COPY).sort()).toEqual([...pushes].sort());
  });

  it.each(pushes)('%s', (kind) => {
    const copy = PUSH_COPY[kind]!;
    const row = rowOf(kind);
    const at = row.findIndex((c) => c.startsWith('`paisaroll://'));
    const achieved = copy.alternates?.['achieved']?.variants ?? [];
    expect([...(copy.title ? [copy.title] : []), ...copy.variants, ...achieved]).toEqual(
      quoted(row[at - 1]!),
    );
    expect(link(copy.deepLink)).toBe(link(quoted(row[at]!)[0]!));
  });

  it('the salary-day push says what §3 says when the monthly read is ready', () => {
    const { N09, N10 } = PUSH_COPY;
    const ours = [
      N09!.alternates!['read']!,
      N09!.alternates!['level_up']!,
      N10!.alternates!['read']!,
    ];
    expect(ours.map((c) => c.variants)).toEqual(
      quoted(merged)
        .filter((t) => t.includes('{month}'))
        .map((t) => [t]),
    );
    const toRead = quoted(rowOfRead())[0]!;
    expect(ours.map((c) => link(c.deepLink))).toEqual(ours.map(() => link(toRead)));
  });
});

/** N11 has no push of its own: it is merged into the salary-day one (§3). */
function rowOfRead() {
  return doc
    .split('\n')
    .find((l) => l.startsWith('| N11 '))!
    .split('|')
    .find((c) => c.includes('paisaroll://'))!;
}
