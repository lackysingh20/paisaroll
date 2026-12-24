import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const SWITCH = fileURLToPath(new URL('../fixtures/api-switch.mjs', import.meta.url));

const freePort = () =>
  new Promise((resolve) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

async function until(check, what) {
  for (let i = 0; i < 100; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`never: ${what}`);
}

/** Whether the pretend api answers; false when nothing listens, as when the server is cut off. */
const answers = (port) =>
  fetch(`http://127.0.0.1:${port}/health`).then(
    (r) => r.ok,
    () => false,
  );

/** The switch around a pretend api. `onTerm` is what that api does when asked to stop. */
async function start(t, onTerm = 'process.exit(0)') {
  const [api, control] = [await freePort(), await freePort()];
  const file = join(mkdtempSync(join(tmpdir(), 'api-switch-')), 'api.mjs');
  writeFileSync(
    file,
    `import { createServer } from 'node:http';
process.on('SIGTERM', () => { ${onTerm} });
console.log('api up');
createServer((q, s) => s.end('ok')).listen(${api}, '127.0.0.1');`,
  );
  const child = spawn(process.execPath, [SWITCH, process.execPath, file], {
    env: { ...process.env, API_URL: `http://127.0.0.1:${api}`, SWITCH_PORT: String(control) },
  });
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  t.after(() => child.kill('SIGTERM'));
  await until(() => answers(api), 'the api starts with the switch');
  const press = async (path, method = 'POST') =>
    (await fetch(`http://127.0.0.1:${control}${path}`, { method })).status;
  return { api, child, press, log: () => log };
}

test('stop answers once nothing listens, and start once the api is healthy again', async (t) => {
  const s = await start(t);
  assert.equal(await s.press('/stop'), 200);
  assert.equal(await answers(s.api), false);
  assert.equal(await s.press('/start'), 200);
  assert.equal(await answers(s.api), true);
});

test('stop and start twice in a row change nothing', async (t) => {
  const s = await start(t);
  assert.equal(await s.press('/start'), 200);
  assert.equal(s.log().match(/api up/g).length, 1);
  assert.equal(await s.press('/stop'), 200);
  assert.equal(await s.press('/stop'), 200);
  assert.equal(await answers(s.api), false);
});

test('an api that ignores the polite stop is killed', async (t) => {
  const s = await start(t, '');
  assert.equal(await s.press('/stop'), 200);
  assert.equal(await answers(s.api), false);
});

test('anything else is refused and leaves the api up', async (t) => {
  const s = await start(t);
  assert.equal(await s.press('/stop', 'GET'), 404);
  assert.equal(await s.press('/drop'), 404);
  assert.equal(await answers(s.api), true);
});

test('the api ends with the switch', async (t) => {
  const s = await start(t);
  s.child.kill('SIGTERM');
  await until(async () => !(await answers(s.api)), 'the api stops with the switch');
});
