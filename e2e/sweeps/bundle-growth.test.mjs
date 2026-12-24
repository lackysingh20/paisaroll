import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { BASELINE, check, write } from './bundle-growth.mjs';

/** An `expo export` folder: one bundle per platform, an asset and a source map that don't count. */
function exportDir(platforms) {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-growth-'));
  const fileMetadata = {};
  for (const [platform, bytes] of Object.entries(platforms)) {
    const js = `_expo/static/js/${platform}`;
    mkdirSync(join(dir, js), { recursive: true });
    writeFileSync(join(dir, js, 'entry.hbc'), Buffer.alloc(bytes));
    writeFileSync(join(dir, js, 'entry.hbc.map'), Buffer.alloc(9_000));
    writeFileSync(join(dir, 'art'), Buffer.alloc(9_000));
    fileMetadata[platform] = { bundle: `${js}/entry.hbc`, assets: [{ path: 'art' }] };
  }
  writeFileSync(join(dir, 'metadata.json'), JSON.stringify({ fileMetadata }));
  return dir;
}

const baseline = { howToRaise: 'Run the command.', bytes: { android: 1000, ios: 2000 } };

test('passes at exactly 2% over the baseline, counting only the JS', () => {
  const { ok, lines } = check(exportDir({ android: 1020, ios: 2040 }), baseline);
  assert.equal(ok, true);
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^android: 1,020 bytes, \+2\.00% on the baseline/);
});

test('fails one byte over, for that platform alone, and says how to raise it', () => {
  const { ok, lines } = check(exportDir({ android: 900, ios: 2041 }), baseline);
  assert.equal(ok, false);
  assert.doesNotMatch(
    lines.find((l) => l.startsWith('android')),
    /over/,
  );
  assert.match(
    lines.find((l) => l.startsWith('ios')),
    /over the 2% allowed/,
  );
  assert.equal(lines.at(-1), 'Run the command.');
});

test('fails when a platform is missing from the export or from the baseline', () => {
  assert.equal(check(exportDir({ android: 1000 }), baseline).ok, false);
  assert.equal(check(exportDir({}), baseline).ok, false);
  assert.equal(
    check(exportDir({ android: 1, ios: 1 }), { ...baseline, bytes: { ios: 2000 } }).ok,
    false,
  );
});

test('writes the new sizes and keeps the instructions', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'baseline-')), 'baseline.json');
  writeFileSync(file, JSON.stringify(baseline));
  write(exportDir({ android: 1500, ios: 2500 }), file);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), {
    howToRaise: 'Run the command.',
    bytes: { android: 1500, ios: 2500 },
  });
});

test('the committed baseline has both platforms and says how to raise it', () => {
  const committed = JSON.parse(readFileSync(BASELINE, 'utf8'));
  assert.deepEqual(Object.keys(committed.bytes), ['android', 'ios']);
  assert.match(committed.howToRaise, /bundle:baseline/);
});
