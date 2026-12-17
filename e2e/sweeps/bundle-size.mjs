/**
 * The app's JS bundle plus assets per platform, from an `expo export` folder (apps/mobile `build`).
 * An early warning for the 30 MB app-size budget (testing.md §2.3; SH §18.3): the native part
 * only changes with a dependency (an ADR), so per-PR growth is mostly here. The store build's real
 * size is WS4's nightly check. Usage: node e2e/sweeps/bundle-size.mjs <export dir>
 */
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** PROPOSED (WS9, 2026-12-17): 10 MB a platform; 7.8 MB Android and 6.7 MB iOS when set. */
export const BUDGET_BYTES = 10 * 1024 * 1024;

const mb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export function platformSizes(dir) {
  const { fileMetadata } = JSON.parse(readFileSync(join(dir, 'metadata.json'), 'utf8'));
  const sizes = {};
  for (const [platform, { bundle, assets }] of Object.entries(fileMetadata)) {
    const files = [bundle, ...assets.map((a) => a.path)];
    sizes[platform] = files.reduce((sum, f) => sum + statSync(join(dir, f)).size, 0);
  }
  return sizes;
}

export function check(dir) {
  const sizes = Object.entries(platformSizes(dir));
  if (sizes.length === 0) return { ok: false, lines: ['No platforms in the export.'] };
  const lines = sizes.map(
    ([platform, bytes]) =>
      `${platform}: ${mb(bytes)} of ${mb(BUDGET_BYTES)}` +
      (bytes > BUDGET_BYTES ? ' — over the budget' : ''),
  );
  return { ok: sizes.every(([, bytes]) => bytes <= BUDGET_BYTES), lines };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  if (!dir) {
    console.error('Usage: node e2e/sweeps/bundle-size.mjs <expo export dir>');
    process.exit(2);
  }
  const { ok, lines } = check(dir);
  for (const line of lines) process.stdout.write(`bundle-size: ${line}\n`);
  process.exit(ok ? 0 : 1);
}
