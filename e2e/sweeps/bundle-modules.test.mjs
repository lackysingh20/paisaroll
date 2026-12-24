import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { check } from './bundle-modules.mjs';

const pnpm = (name) =>
  `/node_modules/.pnpm/${name.replace('/', '+')}@10.0.0/node_modules/${name}/build/npm/esm/index.js`;
const OURS = '/apps/mobile/src/core/telemetry/sentry.ts';

/** An `expo export --source-maps` folder with one source map per platform. */
function exportDir(platforms) {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-modules-'));
  for (const [platform, sources] of Object.entries(platforms)) {
    const js = join(dir, '_expo/static/js', platform);
    mkdirSync(js, { recursive: true });
    writeFileSync(join(js, 'entry-1.hbc.map'), JSON.stringify({ sources }));
  }
  return dir;
}

test('passes a bundle with only the parts of Sentry the app uses', () => {
  const sources = [
    OURS,
    pnpm('@sentry/core'),
    pnpm('@sentry/browser'),
    // The SDK's own phone modules, not the browser packages.
    '/node_modules/@sentry/react-native/dist/js/replay/mobilereplay.js',
    '/node_modules/@sentry/react-native/dist/js/feedback/FeedbackForm.js',
  ];
  const { ok, lines } = check(exportDir({ android: sources, ios: sources }));
  assert.equal(ok, true);
  assert.equal(lines.length, 2);
});

for (const name of [
  '@sentry/replay',
  '@sentry/replay-canvas',
  '@sentry/feedback',
  '@sentry-internal/replay',
  '@sentry-internal/feedback',
]) {
  test(`fails when ${name} is in one platform's bundle, and names it`, () => {
    const { ok, lines } = check(exportDir({ android: [OURS], ios: [OURS, pnpm(name)] }));
    assert.equal(ok, false);
    assert.match(
      lines.find((l) => l.startsWith('ios')),
      new RegExp(`${name}(,|$| )`),
    );
    assert.doesNotMatch(
      lines.find((l) => l.startsWith('android')),
      /@sentry/,
    );
  });
}

test('fails without source maps, so it can never pass by reading nothing', () => {
  assert.equal(check(exportDir({})).ok, false);
  const noMap = exportDir({ android: [OURS] });
  mkdirSync(join(noMap, '_expo/static/js/ios'));
  assert.equal(check(noMap).ok, false);
});
