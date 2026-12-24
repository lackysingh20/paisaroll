/**
 * Browser-only packages that must stay out of the app's bundle, read from the source maps of an
 * `expo export --source-maps` folder (apps/mobile `build`). Sentry's web replay and feedback are
 * code no phone runs (owner, conflict-log 107 M26); `metro.config.js` leaves them out.
 * Usage: node e2e/sweeps/bundle-modules.mjs <export dir>
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const BANNED = /node_modules\/(@sentry(?:-internal)?\/(?:replay|replay-canvas|feedback))\//;

export function check(dir) {
  const js = join(dir, '_expo/static/js');
  const platforms = existsSync(js) ? readdirSync(js) : [];
  if (platforms.length === 0) return { ok: false, lines: [`No bundles in ${js}.`] };
  let ok = true;
  const lines = platforms.map((platform) => {
    const maps = readdirSync(join(js, platform)).filter((f) => f.endsWith('.map'));
    const sources = maps.flatMap(
      (f) => JSON.parse(readFileSync(join(js, platform, f), 'utf8')).sources,
    );
    const found = [...new Set(sources.map((s) => BANNED.exec(s)?.[1]).filter(Boolean))].sort();
    if (maps.length > 0 && found.length === 0) return `${platform}: no browser-only packages`;
    ok = false;
    return maps.length === 0
      ? `${platform}: no source map, export with --source-maps`
      : `${platform}: must not ship ${found.join(', ')} (see metro.config.js)`;
  });
  return { ok, lines };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  if (!dir) {
    console.error('Usage: node e2e/sweeps/bundle-modules.mjs <expo export dir>');
    process.exit(2);
  }
  const { ok, lines } = check(dir);
  for (const line of lines) process.stdout.write(`bundle-modules: ${line}\n`);
  process.exit(ok ? 0 : 1);
}
