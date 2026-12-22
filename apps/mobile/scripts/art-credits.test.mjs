import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { problems, toMarkdown } from './art-credits.mjs';

const credit = (file, more) => ({
  file,
  title: 'Tick',
  author: 'A. Artist',
  sourceUrl: 'https://example.com/tick',
  licence: 'MIT',
  licenceUrl: 'https://example.com/licence',
  changes: 'None.',
  ...more,
});

function artDir(files) {
  const dir = mkdtempSync(join(tmpdir(), 'art-credits-'));
  mkdirSync(join(dir, 'lottie'));
  for (const file of files) writeFileSync(join(dir, file), '{}');
  return dir;
}

test('passes when every file has an entry and every entry a file', () => {
  const dir = artDir(['credits.json', 'bridge.webp', 'lottie/tick.json']);
  assert.deepEqual(problems(dir, [credit('bridge.webp'), credit('lottie/tick.json')]), []);
});

test('fails for a file with no entry, in a subfolder too', () => {
  const dir = artDir(['credits.json', 'lottie/tick.json']);
  assert.deepEqual(problems(dir, []), ['lottie/tick.json has no entry in credits.json']);
});

test('fails for an entry whose file is missing', () => {
  const dir = artDir(['credits.json']);
  assert.deepEqual(problems(dir, [credit('gone.webp')]), [
    'credits.json names gone.webp, which is not there',
  ]);
});

test('fails for an entry with a field left out or empty', () => {
  const dir = artDir(['credits.json', 'a.webp']);
  assert.deepEqual(problems(dir, [credit('a.webp', { author: '', licence: undefined })]), [
    'a.webp: author is missing',
    'a.webp: licence is missing',
  ]);
});

test('the doc has a row per file, with its source and licence linked', () => {
  const md = toMarkdown([credit('lottie/tick.json')]);
  assert.match(
    md,
    /\| `lottie\/tick\.json` \| \[Tick\]\(https:\/\/example\.com\/tick\) \| A\. Artist \| \[MIT\]\(https:\/\/example\.com\/licence\) \| None\. \|/,
  );
});

test('one entry covers a picture’s 1x, 2x and 3x files', () => {
  const dir = artDir(['credits.json', 'bell.webp', 'bell@2x.webp', 'bell@3x.webp']);
  assert.deepEqual(problems(dir, [credit('bell.webp')]), []);
});

test('a 2x file without its 1x still needs an entry', () => {
  const dir = artDir(['credits.json', 'bell@2x.webp']);
  assert.deepEqual(problems(dir, []), ['bell@2x.webp has no entry in credits.json']);
});
