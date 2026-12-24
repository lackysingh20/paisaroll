// Drill for docs/infra/runbooks/secret-leak.md: rotates each secret we can rotate without a
// provider, against the built api (dist/) and a throwaway Postgres, and checks what members see at
// every step. Uses made-up keys and test numbers only; touches no cloud project.
//   pnpm --filter @paisaroll/api build && node apps/api/scripts/secret-rotation-drill.mjs
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { spawn } from 'node:child_process';
import { createHmac, hkdfSync, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const key = () => randomBytes(32).toString('hex');
const CODE = '246810';
let consents;
let failed = 0;

function check(what, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed += 1;
  console.warn(
    `  ${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`}`,
  );
}
const section = (name) => console.warn(`\n${name}`);

const container = await new PostgreSqlContainer('mirror.gcr.io/library/postgres:17-alpine').start();
const admin = new pg.Pool({ connectionString: container.getConnectionUri(), max: 1 });

// The api signs in as its own role, so its password can be rotated under it.
const dbPassword = { v1: key(), v2: key() };
await admin.query(`create role drill_app login superuser password '${dbPassword.v1}'`);

const phones = Array.from({ length: 8 }, (_, i) => `+91900000000${i}`);
const secrets = {
  JWT_SIGNING_KEY: key(),
  OTP_HMAC_KEY: key(),
  PHONE_HMAC_KEY: key(),
  PHONE_ENCRYPTION_KEY: key(),
  REVENUECAT_WEBHOOK_SECRET: key(),
  DB_PASSWORD: dbPassword.v1,
};
const env = (changes = {}) => ({
  APP_ENV: 'test',
  LOG_LEVEL: 'warn',
  OTP_TEST_NUMBERS: phones.join(','),
  OTP_TEST_CODE: CODE,
  DB_HOST: container.getHost(),
  DB_PORT: String(container.getPort()),
  DB_NAME: container.getDatabase(),
  DB_USER: 'drill_app',
  DB_SSL: 'disable',
  ...secrets,
  ...changes,
});

/** Runs a one-off bundle; returns its exit code and its last JSON log line. */
async function run(name, changes) {
  const child = spawn(process.execPath, [`${dist}${name}.js`], { env: env(changes) });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  const [code] = await once(child, 'close');
  return { code, line: JSON.parse(out.trim().split('\n').at(-1) || '{}') };
}

async function freePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  return port;
}

/** Starts the api as a new revision would, runs `use` against it, and stops it. */
async function withApi(changes, use) {
  const port = await freePort();
  const child = spawn(process.execPath, [`${dist}server.js`], {
    env: env({ PORT: String(port), ...changes }),
  });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  const base = `http://127.0.0.1:${port}`;
  try {
    for (let i = 0; ; i += 1) {
      if (child.exitCode !== null || i > 100) throw new Error(`the api didn't start:\n${out}`);
      if (
        await fetch(`${base}/health`).then(
          (r) => r.ok,
          () => false,
        )
      )
        break;
      await new Promise((r) => setTimeout(r, 100));
    }
    return await use(
      async (method, path, { body, token, headers } = {}) => {
        const res = await fetch(base + path, {
          method,
          headers: {
            'content-type': 'application/json',
            ...(token ? { authorization: `Bearer ${token}` } : {}),
            ...headers,
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
        const json = await res.json().catch(() => null);
        return { status: res.status, code: json?.error?.code, body: json };
      },
      () => out,
    );
  } finally {
    if (child.exitCode === null) {
      child.kill('SIGTERM');
      await once(child, 'exit');
    }
  }
}

async function send(call, phone, deviceId) {
  const res = await call('POST', '/auth/otp/send', { body: { phone, deviceId } });
  if (res.status !== 202) throw new Error(`code not sent: ${res.status} ${res.code}`);
  return res.body.otpRequestId;
}
const verify = (call, phone, deviceId, otpRequestId) =>
  call('POST', '/auth/otp/verify', {
    body: {
      otpRequestId,
      phone,
      code: CODE,
      device: { deviceId, platform: 'android', appVersion: '1.0.0' },
      consents,
      ageConfirmed: true,
    },
  });
async function signIn(call, phone) {
  const deviceId = randomUUID();
  const res = await verify(call, phone, deviceId, await send(call, phone, deviceId));
  if (res.status !== 200) throw new Error(`sign-in failed: ${res.status} ${res.code}`);
  return { deviceId, ...res.body.tokens };
}
const me = async (call, token) => (await call('GET', '/me', { token })).status;

/** What a thief with the leaked signing key can make (the scheme in src/core/jwt.ts). */
function forge(token, secret) {
  const k = Buffer.from(hkdfSync('sha256', secret, Buffer.alloc(0), 'paisaroll/jwt/v1', 32));
  const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const kid = createHmac('sha256', k).update('key-id').digest().subarray(0, 6).toString('hex');
  const input = `${b64({ alg: 'HS256', typ: 'JWT', kid })}.${token.split('.')[1]}`;
  return `${input}.${createHmac('sha256', k).update(input).digest('base64url')}`;
}

async function drill() {
  // One member who stays signed in through every rotation.
  const phone = phones[0];
  let member = await withApi({}, (call) => signIn(call, phone));
  const refresh = async (call) => {
    const res = await call('POST', '/auth/refresh', {
      body: { refreshToken: member.refreshToken, deviceId: member.deviceId },
    });
    if (res.status === 200) member = { ...member, ...(res.body.tokens ?? res.body) };
    return res.status;
  };

  section('jwt-signing-key, planned (secret-rotation.md section 2)');
  const jwt1 = secrets.JWT_SIGNING_KEY;
  const oldToken = member.accessToken;
  secrets.JWT_SIGNING_KEY = key();
  await withApi({ JWT_SIGNING_KEY_PREVIOUS: jwt1 }, async (call) => {
    check('with the previous key mapped, the old token still works', await me(call, oldToken), 200);
    check('a refresh works', await refresh(call), 200);
    check('the token signed with the new key works', await me(call, member.accessToken), 200);
  });
  await withApi({}, async (call) => {
    check('without the previous key, the old token is refused', await me(call, oldToken), 401);
    check('the new token still works', await me(call, member.accessToken), 200);
  });

  section('jwt-signing-key, leaked: no previous key');
  const leaked = secrets.JWT_SIGNING_KEY;
  const forged = forge(member.accessToken, leaked);
  await withApi({}, async (call) => {
    check('before: a token forged with the leaked key is accepted', await me(call, forged), 200);
  });
  secrets.JWT_SIGNING_KEY = key();
  await withApi({}, async (call) => {
    check('after: the forged token is refused', await me(call, forged), 401);
    check("the member's own token is refused too", await me(call, member.accessToken), 401);
    check('the app refreshes without a new sign-in', await refresh(call), 200);
    check('and carries on', await me(call, member.accessToken), 200);
  });

  section('otp-hmac-key');
  const waiting = { deviceId: randomUUID(), phone: phones[1] };
  await withApi({}, async (call) => {
    waiting.id = await send(call, waiting.phone, waiting.deviceId);
  });
  secrets.OTP_HMAC_KEY = key();
  await withApi({}, async (call) => {
    const res = await verify(call, waiting.phone, waiting.deviceId, waiting.id);
    check(
      'a code sent before the rotation is refused',
      [res.status, res.code],
      [400, 'otp_invalid'],
    );
    check('a new code signs in', Boolean((await signIn(call, phones[2])).accessToken), true);
  });

  section('phone-encryption-key (secret-rotation.md section 6)');
  const phone1 = secrets.PHONE_ENCRYPTION_KEY;
  const phone2 = key();
  await withApi({ PHONE_ENCRYPTION_KEY_PREVIOUS: phone2 }, async (call) => {
    check(
      'step 2, the new key readable: the profile opens',
      await me(call, member.accessToken),
      200,
    );
  });
  secrets.PHONE_ENCRYPTION_KEY = phone2;
  let late;
  await withApi({ PHONE_ENCRYPTION_KEY_PREVIOUS: phone1 }, async (call) => {
    check('step 3, keys swapped: the profile opens', await me(call, member.accessToken), 200);
    late = await signIn(call, phones[3]);
  });
  await withApi({}, async (call) => {
    check('if step 4 is skipped, old profiles fail', await me(call, member.accessToken), 500);
  });
  const rekey = () => run('rekey-phones', { PHONE_ENCRYPTION_KEY_PREVIOUS: phone1 });
  const summary = ({ code, line }) => [code, line.rekeyed, line.unreadable];
  check('step 4: the job re-encrypts the two older numbers', summary(await rekey()), [0, 2, 0]);
  check('step 5: the second run finds none', summary(await rekey()), [0, 0, 0]);
  await withApi({}, async (call) => {
    check('step 6, one key: the profile opens', await me(call, member.accessToken), 200);
    check('and so does one written during the rotation', await me(call, late.accessToken), 200);
  });

  section('revenuecat-webhook-secret');
  const webhook1 = secrets.REVENUECAT_WEBHOOK_SECRET;
  secrets.REVENUECAT_WEBHOOK_SECRET = key();
  await withApi({}, async (call) => {
    const event = (authorization) =>
      call('POST', '/webhooks/revenuecat', {
        headers: { authorization },
        body: { event: { id: randomUUID() } },
      }).then((r) => r.status);
    check('the old secret is refused', await event(webhook1), 401);
    check('the new one is accepted', await event(secrets.REVENUECAT_WEBHOOK_SECRET), 200);
  });

  section('db-password (secret-rotation.md section 3)');
  await withApi({}, async (call) => {
    check('before: the api reads the database', await me(call, member.accessToken), 200);
    await admin.query(`alter role drill_app password '${dbPassword.v2}'`);
    check('a connection that is already open carries on', await me(call, member.accessToken), 200);
  });
  await withApi({}, async (call, logs) => {
    check('a new connection with the old password fails', await me(call, member.accessToken), 500);
    // The answer can arrive before the log line does.
    for (let i = 0; i < 30 && !logs().includes('28P01'); i += 1) {
      await new Promise((r) => setTimeout(r, 100));
    }
    check('and the log says why (28P01)', logs().includes('28P01'), true);
  });
  secrets.DB_PASSWORD = dbPassword.v2;
  await withApi({}, async (call) => {
    check('a new revision with the new password works', await me(call, member.accessToken), 200);
  });
}

try {
  check('migrations apply', (await run('migrate')).code, 0);
  // The migrations publish the first config, with the consent versions a sign-in must name.
  const config = await admin.query('select "values" from app_config order by version desc limit 1');
  consents = ['terms_privacy', 'account_updates'].map((type) => ({
    type,
    documentVersion: config.rows[0].values[`consent.${type}.version`],
  }));
  await drill();
} finally {
  await admin.end();
  await container.stop();
}
console.warn(failed ? `\n${failed} check(s) FAILED` : '\nEvery check passed');
process.exitCode = failed ? 1 : 0;
