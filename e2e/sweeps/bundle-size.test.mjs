import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { ART_BUDGET_BYTES, BUDGET_BYTES, check, checkArt, platformSizes } from './bundle-size.mjs';

const MB = 1024 * 1024;

/** An `expo export` output folder: metadata.json, one bundle per platform, shared assets. */
function exportDir({ android, ios, asset }) {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'a.hbc'), Buffer.alloc(android));
  writeFileSync(join(dir, 'i.hbc'), Buffer.alloc(ios));
  writeFileSync(join(dir, 'assets', 'x'), Buffer.alloc(asset));
  const assets = [{ path: 'assets/x', ext: 'png' }];
  writeFileSync(
    join(dir, 'metadata.json'),
    JSON.stringify({
      fileMetadata: {
        android: { bundle: 'a.hbc', assets },
        ios: { bundle: 'i.hbc', assets },
      },
    }),
  );
  return dir;
}

test('counts each platform’s bundle plus the assets it lists', () => {
  const dir = exportDir({ android: 3 * MB, ios: 2 * MB, asset: MB });
  assert.deepEqual(platformSizes(dir), { android: 4 * MB, ios: 3 * MB });
});

test('passes within the budget and names each platform', () => {
  const dir = exportDir({ android: 3 * MB, ios: 2 * MB, asset: MB });
  const { ok, lines } = check(dir);
  assert.equal(ok, true);
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^android: 4\.0 MB of 10\.0 MB/);
});

test('fails a platform over the budget', () => {
  const dir = exportDir({ android: BUDGET_BYTES, ios: MB, asset: 1 });
  const { ok, lines } = check(dir);
  assert.equal(ok, false);
  assert.match(lines[0], /^android: .* over the budget/);
  assert.doesNotMatch(lines[1], /over the budget/);
});

test('fails when the export has no platforms', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  writeFileSync(join(dir, 'metadata.json'), JSON.stringify({ fileMetadata: {} }));
  assert.equal(check(dir).ok, false);
});

/** An art folder with one file at the top and one in a subfolder. */
function artDir(top, nested) {
  const dir = mkdtempSync(join(tmpdir(), 'art-size-'));
  mkdirSync(join(dir, 'lottie'));
  writeFileSync(join(dir, 'a.webp'), Buffer.alloc(top));
  writeFileSync(join(dir, 'lottie', 'b.json'), Buffer.alloc(nested));
  return dir;
}

test('art: reports the total of every file in the folder, to the KB', () => {
  assert.deepEqual(checkArt(artDir(MB, 512 * 1024)), {
    ok: true,
    lines: ['art: 1536 KB of 4096 KB'],
  });
});

test('art: passes at 4 MB and fails above it', () => {
  assert.equal(checkArt(artDir(ART_BUDGET_BYTES - 1, 1)).ok, true);
  const { ok, lines } = checkArt(artDir(ART_BUDGET_BYTES, 1));
  assert.equal(ok, false);
  assert.match(lines[0], /over the budget/);
});
