// Drill for docs/infra/runbooks/secret-leak.md: rotates each secret we can rotate without a
// provider, and MSG91's key as a dry run against a stand-in for MSG91 on this machine, against the built api (dist/) and a throwaway Postgres, and checks what members see at
// every step. Uses made-up keys and test numbers only; touches no cloud project.
//   pnpm --filter @paisaroll/api build && node apps/api/scripts/secret-rotation-drill.mjs
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { spawn } from 'node:child_process';
import { createHmac, hkdfSync, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer as createHttpServer } from 'node:http';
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

/**
 * MSG91 as this drill needs it: takes a send from a key that is switched on, and answers any other
 * with an error in a 200, the reply that is easiest to miss.
 */
async function standInMsg91() {
  const on = new Set();
  const used = [];
  const server = createHttpServer((req, res) => {
    req.resume();
    const accepted = on.has(req.headers.authkey);
    if (accepted) used.push(req.headers.authkey);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ type: accepted ? 'success' : 'error' }));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  // Loaded before the api: sends to MSG91 go to the stand-in, and nothing else leaves the machine.
  const redirect = `const real = globalThis.fetch;
globalThis.fetch = (to, init) => {
  if (new URL(to).host !== 'control.msg91.com') throw new Error('the drill calls no provider');
  return real(${JSON.stringify(url)}, init);
};`;
  return {
    on,
    used,
    env: {
      EXTERNAL_PROVIDERS: 'live',
      OTP_TEST_NUMBERS: '',
      OTP_TEST_CODE: '',
      MSG91_TEMPLATE_ID: 'drill',
      NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(redirect)}`,
    },
    close: () => server.close(),
  };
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

  section('revenuecat-webhook-secret, dry run: this script stands in for RevenueCat');
  const webhook1 = secrets.REVENUECAT_WEBHOOK_SECRET;
  const post = async (call, authorization, id = randomUUID()) =>
    (
      await call('POST', '/webhooks/revenuecat', {
        headers: { authorization },
        body: { event: { id } },
      })
    ).status;
  const recorded = async (id) =>
    (await admin.query('select processed_at from webhook_events where event_id = $1', [id])).rows;
  const madeUp = randomUUID();
  await withApi({}, async (call) => {
    check(
      'leaked: a made-up event with the secret is taken',
      await post(call, webhook1, madeUp),
      200,
    );
    check('but only recorded, never acted on', await recorded(madeUp), [{ processed_at: null }]);
  });
  const webhook2 = key();
  secrets.REVENUECAT_WEBHOOK_SECRET = webhook2;
  await withApi({}, async (call, logs) => {
    const missed = randomUUID();
    check('the old secret is refused', await post(call, webhook1), 401);
    check(
      'an event before the dashboard is changed is refused',
      await post(call, webhook1, missed),
      401,
    );
    check('and leaves no row', await recorded(missed), []);
    check('its retry with the new secret is accepted', await post(call, webhook2, missed), 200);
    check('a second retry is accepted too', await post(call, webhook2, missed), 200);
    check('and is recorded once', (await recorded(missed)).length, 1);
    check(
      'neither secret is in the log',
      [webhook1, webhook2].some((k) => logs().includes(k)),
      false,
    );
  });
  await withApi({ REVENUECAT_WEBHOOK_SECRET: 'UNSET' }, async (call) => {
    check('with no secret set, everything is refused', await post(call, 'UNSET'), 401);
  });

  section('msg91-auth-key, dry run: a stand-in for MSG91 (secret-rotation.md section 4)');
  const msg91 = await standInMsg91();
  try {
    const [sms1, sms2] = [key(), key()];
    const ask = async (call, to) => {
      const { status, code } = await call('POST', '/auth/otp/send', {
        body: { phone: to, deviceId: randomUUID() },
      });
      return code ? [status, code] : [status];
    };
    const failing = [503, 'otp_send_failed'];
    msg91.on.add(sms1);
    await withApi({ ...msg91.env, MSG91_AUTH_KEY: sms1 }, async (call) => {
      check('before: a code goes out with the old key', await ask(call, phones[4]), [202]);
      msg91.on.add(sms2);
      check('step 1, both keys on: nothing changes', await ask(call, phones[5]), [202]);
    });
    await withApi({ ...msg91.env, MSG91_AUTH_KEY: sms2 }, async (call) => {
      check('step 2, the new revision: a code goes out', await ask(call, phones[6]), [202]);
      msg91.on.delete(sms1);
      check('step 3, the old key off: codes still go out', await ask(call, phones[7]), [202]);
      check('each send used the key of its revision', msg91.used, [sms1, sms1, sms2, sms2]);
    });
    await withApi({ ...msg91.env, MSG91_AUTH_KEY: sms1 }, async (call, logs) => {
      check(
        'wrong order, the key in use is off: no code',
        await ask(call, '+919000000010'),
        failing,
      );
      check('signed-in members carry on', await me(call, member.accessToken), 200);
      for (let i = 0; i < 30 && !logs().includes('otp_send_failed'); i += 1) {
        await new Promise((r) => setTimeout(r, 100));
      }
      check('and the log says otp_send_failed', logs().includes('"code":"otp_send_failed"'), true);
      check(
        'without the key or the number',
        [sms1, '9000000010'].some((v) => logs().includes(v)),
        false,
      );
    });
    await withApi({ ...msg91.env, MSG91_AUTH_KEY: 'UNSET' }, async (call) => {
      check('no key set yet: no code', await ask(call, '+919000000011'), failing);
    });
  } finally {
    msg91.close();
  }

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
