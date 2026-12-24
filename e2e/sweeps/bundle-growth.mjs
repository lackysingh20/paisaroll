/**
 * Fails when a platform's JS bundle has grown more than 2% over the committed baseline
 * (apps/mobile/bundle-baseline.json, which says how to raise it). `bundle-size.mjs` holds the
 * overall budget; this one catches a jump in the PR that makes it. Assets don't count here.
 * Usage: node e2e/sweeps/bundle-growth.mjs <export dir> [--write]
 */
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BASELINE = fileURLToPath(
  new URL('../../apps/mobile/bundle-baseline.json', import.meta.url),
);
const ALLOWED_PERCENT = 2;

function jsSizes(dir) {
  const { fileMetadata } = JSON.parse(readFileSync(join(dir, 'metadata.json'), 'utf8'));
  return Object.fromEntries(
    Object.entries(fileMetadata)
      .map(([platform, { bundle }]) => [platform, statSync(join(dir, bundle)).size])
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}

const readBaseline = (file) => JSON.parse(readFileSync(file, 'utf8'));

export function check(dir, baseline = readBaseline(BASELINE)) {
  const sizes = jsSizes(dir);
  const platforms = [...new Set([...Object.keys(baseline.bytes), ...Object.keys(sizes)])].sort();
  let ok = true;
  const lines = platforms.map((platform) => {
    const was = baseline.bytes[platform];
    const now = sizes[platform];
    if (!was || !now) {
      ok = false;
      return `${platform}: missing from the ${now ? 'baseline' : 'export'}`;
    }
    const percent = ((now - was) / was) * 100;
    // In whole bytes, so the limit itself passes.
    const over = (now - was) * 100 > was * ALLOWED_PERCENT;
    if (over) ok = false;
    const change = `${percent < 0 ? '' : '+'}${percent.toFixed(2)}%`;
    return (
      `${platform}: ${now.toLocaleString('en-US')} bytes, ${change} on the baseline` +
      (over ? ` — over the ${ALLOWED_PERCENT}% allowed` : '')
    );
  });
  return { ok, lines: ok ? lines : [...lines, baseline.howToRaise] };
}

export function write(dir, file = BASELINE) {
  const next = { ...readBaseline(file), bytes: jsSizes(dir) };
  writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, flag] = process.argv.slice(2);
  if (!dir) {
    console.error('Usage: node e2e/sweeps/bundle-growth.mjs <expo export dir> [--write]');
    process.exit(2);
  }
  if (flag === '--write') write(dir);
  const { ok, lines } = check(dir);
  for (const line of lines) process.stdout.write(`bundle-growth: ${line}\n`);
  process.exit(ok ? 0 : 1);
}
