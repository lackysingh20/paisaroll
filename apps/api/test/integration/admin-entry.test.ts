import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createServer, type AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { TEST_ENV } from '../support/config';
import { TEST_IAP_AUDIENCE } from '../support/iap';

const apiRoot = fileURLToPath(new URL('../..', import.meta.url));

async function freePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, 'close');
  return port;
}

/** Resolves once the process writes `text` to stderr; rejects if it exits first. */
function waitForOutput(child: ChildProcess, text: string) {
  return new Promise<void>((resolve, reject) => {
    let output = '';
    child.stderr!.on('data', (chunk: Buffer) => {
      output += chunk.toString();
      if (output.includes(text)) resolve();
    });
    child.once('exit', (code) =>
      reject(new Error(`exited with ${code} before "${text}":\n${output}`)),
    );
  });
}

// The real entry file, as Cloud Run starts it, with admin-api's env (no JWT or OTP keys).
describe('admin-api entry point', () => {
  let child: ChildProcess;
  let base: string;

  beforeAll(async () => {
    const db = new URL(inject('databaseUrl'));
    const port = await freePort();
    child = spawn(`${apiRoot}node_modules/.bin/tsx`, ['src/entrypoints/admin.ts'], {
      cwd: apiRoot,
      env: {
        PATH: process.env.PATH,
        PORT: String(port),
        APP_ENV: TEST_ENV.APP_ENV,
        LOG_LEVEL: 'warn',
        PHONE_HMAC_KEY: TEST_ENV.PHONE_HMAC_KEY,
        PHONE_ENCRYPTION_KEY: TEST_ENV.PHONE_ENCRYPTION_KEY,
        IAP_AUDIENCE: TEST_IAP_AUDIENCE,
        SENTRY_DSN: 'UNSET',
        DB_HOST: db.hostname,
        DB_PORT: db.port,
        DB_NAME: db.pathname.slice(1),
        DB_USER: decodeURIComponent(db.username),
        DB_PASSWORD: decodeURIComponent(db.password),
        DB_SSL: 'disable',
      },
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    await waitForOutput(child, 'admin-api listening');
    base = `http://127.0.0.1:${port}`;
  }, 60_000);

  afterAll(async () => {
    if (child.exitCode !== null) return;
    child.kill('SIGTERM');
    await once(child, 'exit');
  });

  it('serves the admin routes, behind IAP', async () => {
    const res = await fetch(`${base}/admin/me`);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toMatchObject({ code: 'unauthorized' });
    expect(body.error.requestId).toEqual(expect.any(String));
  });

  it('still answers /health and 404s a path nothing serves', async () => {
    expect((await fetch(`${base}/health`)).status).toBe(200);
    expect((await fetch(`${base}/no-such-route`)).status).toBe(404);
  });
});
