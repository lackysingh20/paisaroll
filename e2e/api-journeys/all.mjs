/**
 * Every api journey, each on a stack of its own, two at a time (JOURNEYS_AT_ONCE changes that).
 *   docker compose -f infra/docker/compose.yml build   # the images under test
 *   node e2e/api-journeys/all.mjs [name…]
 */
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('./', import.meta.url));
const wanted = process.argv.slice(2);
const queue = readdirSync(dir)
  .filter((f) => /^j\d\d.*\.mjs$/.test(f))
  .filter((f) => wanted.length === 0 || wanted.some((w) => f.startsWith(w)))
  .sort()
  .map((file, i) => ({ file, port: 18081 + i }));
let failed = 0;

async function worker() {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const { file, port } = next;
    let output = '';
    const code = await new Promise((resolve) => {
      const child = spawn(process.execPath, [`${dir}${file}`], {
        env: { ...process.env, JOURNEY_PORT: String(port) },
      });
      child.stdout.on('data', (d) => (output += d));
      child.stderr.on('data', (d) => (output += d));
      child.on('close', resolve);
    });
    if (code !== 0) failed += 1;
    // A journey that is right prints its last line and what is known; a wrong one prints every step.
    const lines = output.trimEnd().split('\n');
    console.warn(
      (code === 0
        ? lines.filter((l, i) => /^ {2}known/.test(l) || i === lines.length - 1)
        : lines
      ).join('\n'),
    );
  }
}

await Promise.all(Array.from({ length: Number(process.env.JOURNEYS_AT_ONCE ?? 2) }, worker));
console.warn(failed === 0 ? 'every journey is right' : `${failed} journeys have something wrong`);
process.exitCode = failed === 0 ? 0 : 1;
