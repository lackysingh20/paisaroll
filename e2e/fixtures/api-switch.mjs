/**
 * Runs the local api and lets a flow cut the phone off from it, for the iOS nightly: Maestro can't
 * switch a simulator's network, so the server goes away instead. The phone still has a connection, so
 * only what waits for the server shows (offline-sync.md §11), not the offline banner or "Needs
 * internet", which follow the phone's own network.
 *
 *   API_URL=http://127.0.0.1:8080 SWITCH_PORT=8070 node e2e/fixtures/api-switch.mjs <command…>
 *
 *   POST /stop    stops the api and answers once it has ended: the port then refuses connections.
 *   POST /start   starts it again and answers once GET /health does.
 *
 * Both change nothing when there is nothing to do. The api's output goes to this one's, as if it ran
 * by itself. Local addresses only; flows use it through e2e/flows/common/server.js. Tested in
 * e2e/sweeps/api-switch.test.mjs.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

const [command, ...args] = process.argv.slice(2);
const { API_URL = 'http://127.0.0.1:8080', SWITCH_PORT = '8070' } = process.env;
/** How long a polite stop may take before the api is killed. */
const STOP_MS = 2_000;
const START_MS = 60_000;

let api = null;

function run() {
  const child = spawn(command, args, { stdio: 'inherit' });
  child.once('exit', () => {
    if (api === child) api = null;
  });
  api = child;
}

async function stop() {
  if (!api) return;
  const child = api;
  const ended = once(child, 'exit');
  child.kill('SIGTERM');
  const kill = setTimeout(() => child.kill('SIGKILL'), STOP_MS);
  await ended;
  clearTimeout(kill);
}

async function start() {
  if (!api) run();
  for (const until = Date.now() + START_MS; Date.now() < until; await sleep(100)) {
    if (!api) throw new Error('The api ended as it started');
    const up = await fetch(`${API_URL}/health`).then(
      (r) => r.ok,
      () => false,
    );
    if (up) return;
  }
  throw new Error('The api never got healthy');
}

run();
createServer((req, res) => {
  const act = req.method === 'POST' ? { '/stop': stop, '/start': start }[req.url] : undefined;
  if (!act) return void res.writeHead(404).end();
  act().then(
    () => res.writeHead(200).end(),
    (e) => res.writeHead(500).end(e.message),
  );
}).listen(Number(SWITCH_PORT), '127.0.0.1');

for (const signal of ['SIGTERM', 'SIGINT'])
  process.on(signal, () => void stop().then(() => process.exit(0)));
