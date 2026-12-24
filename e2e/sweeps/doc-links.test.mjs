import assert from 'node:assert/strict';
import test from 'node:test';

import { anchors, links, problems } from './doc-links.mjs';

/** `problems` over an in-memory set of files; a path ending in `/` is a folder. */
const check = (files) =>
  problems(
    Object.keys(files).filter((f) => f.endsWith('.md')),
    {
      read: (p) => files[p],
      exists: (p) => p in files || `${p}/` in files,
    },
  );

test('passes links to a file, a folder and a heading that exist', () => {
  assert.deepEqual(
    check({
      'docs/a.md': '# A\n\n[b](b.md) [c](../README.md#quick-start) [d](sub/) [top](#a)\n',
      'docs/b.md': '# B\n',
      'docs/sub/': '',
      'README.md': '# Readme\n\n## Quick start\n',
    }),
    [],
  );
});

test('fails a link to a file that is not there, with its line', () => {
  assert.deepEqual(check({ 'docs/a.md': '# A\n\nSee [b](gone.md).\n' }), [
    'docs/a.md:3: gone.md: no such file',
  ]);
});

test('fails an anchor that no heading has, in this file or another', () => {
  assert.deepEqual(check({ 'docs/a.md': '# A\n[x](#b)\n[y](b.md#c)\n', 'docs/b.md': '# B\n' }), [
    'docs/a.md:2: #b: no such heading',
    'docs/a.md:3: b.md#c: no such heading',
  ]);
});

test('fails a link that leaves the repo', () => {
  assert.deepEqual(check({ 'docs/a.md': '[x](../../other/x.md)' }), [
    'docs/a.md:1: ../../other/x.md: outside the repo',
  ]);
});

test('checks reference definitions, images, HTML links and links with a title', () => {
  assert.deepEqual(
    check({
      'docs/a.md':
        '[one][1]\n\n[1]: gone1.md\n\n![pic](gone2.png)\n<a href="gone3.md">x</a>\n[t](gone4.md "Title")\n[s](<gone 5.md>)\n',
    }),
    [
      'docs/a.md:3: gone1.md: no such file',
      'docs/a.md:5: gone2.png: no such file',
      'docs/a.md:6: gone3.md: no such file',
      'docs/a.md:7: gone4.md: no such file',
      'docs/a.md:8: gone 5.md: no such file',
    ],
  );
});

test('leaves web, mail and app links alone', () => {
  assert.deepEqual(
    check({
      'docs/a.md': '[a](https://x.y/z.md#q) [b](mailto:a@b.c) [c](paisaroll://home) [d](//x.y/z)',
    }),
    [],
  );
});

test('does not read code: fences, longer fences, spans and comments', () => {
  assert.deepEqual(
    links(
      [
        '```md',
        '[a](gone.md)',
        '```',
        '````',
        '```',
        '[b](gone.md)',
        '````',
        '  ~~~',
        '  [c](gone.md)',
        '  ~~~',
        '`[d](gone.md)` and ``[e](`gone.md`)``',
        '<!-- [f](gone.md)',
        '[g](gone.md) -->',
        '[`h`](real.md)',
      ].join('\n'),
    ),
    [{ line: 14, target: 'real.md' }],
  );
});

test('a path with brackets, spaces or percent signs is read whole', () => {
  assert.deepEqual(
    check({
      'docs/a.md': '[x](../app/(tabs)/index.tsx) [y](with%20space.md) [z](%E0%A4%A.md)',
      'app/(tabs)/index.tsx': '',
      'docs/with space.md': '',
    }),
    ['docs/a.md:1: %E0%A4%A.md: no such file'],
  );
});

test('a path from the root starts at the repo, as on GitHub', () => {
  assert.deepEqual(check({ 'docs/a.md': '[x](/README.md) [y](/gone.md)', 'README.md': '' }), [
    'docs/a.md:1: /gone.md: no such file',
  ]);
});

test('anchors are the ones GitHub gives headings', () => {
  assert.deepEqual(
    [
      ...anchors(
        [
          '# 2.5 Rate limits & lockouts',
          '## `DB_POOL_MAX` and _this_ *one*',
          '## [Linked](x.md) heading ##',
          '## Same',
          '## Same',
          '## A — B (C/D)',
          '## ₹1,00,000 a month',
          'Setext',
          '===',
          '```',
          '# not a heading',
          '```',
          '<a id="by-hand"></a>',
          '#no space',
        ].join('\n'),
      ),
    ],
    [
      '25-rate-limits--lockouts',
      'db_pool_max-and-this-one',
      'linked-heading',
      'same',
      'same-1',
      'a--b-cd',
      '100000-a-month',
      'setext',
      'by-hand',
    ],
  );
});

test('an anchor on a file that is not Markdown is not checked', () => {
  assert.deepEqual(check({ 'docs/a.md': '[x](../x.ts#L10)', 'x.ts': 'a' }), []);
});
