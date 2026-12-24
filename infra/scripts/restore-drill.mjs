#!/usr/bin/env node
/**
 * The database restore drill, on this machine (docs/engineering/runbooks/database-restore.md §7).
 *
 *   node infra/scripts/restore-drill.mjs              # builds the api image first
 *   node infra/scripts/restore-drill.mjs --no-build   # uses paisaroll/api:local as it is
 *
 * It starts Postgres and the api from the Compose file, gives four accounts some data, dumps the
 * database, lets life go on, drops the database, restores the dump and runs the runbook's cut-over
 * steps. Then it checks that every table came back row for row and that phones resync. Exit code 0
 * means every check passed.
 *
 * It works in a Compose project of its own, with its own database volume, and removes both at the
 * end. It never touches the local stack or anything in Google Cloud.
 *
 * What it can't show: Cloud SQL's clone and the Terraform change that points services at it. The
 * phones here are a small stand-in that follows offline-sync.md §13, against the real api. The
 * app's own engine is tested for the same case in apps/mobile/src/core/outbox/sync.test.ts.
 */
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const PROJECT = 'paisaroll-restore-drill';
const PORT = process.env.DRILL_API_PORT ?? '18080';
const API = `http://127.0.0.1:${PORT}`;
const DUMP = '/tmp/drill.dump';
const EPOCH_SQL = readFileSync(
  new URL('../../docs/engineering/runbooks/sql/raise-sync-epoch.sql', import.meta.url),
  'utf8',
);
/** Longer than the 30 days an account waits before it is erased (retention.md §7). */
const PAST_ERASURE = '31';

// ---------------------------------------------------------------- Compose and Postgres

function compose(args, { input } = {}) {
  const files = ['-f', 'infra/docker/compose.yml', '-f', 'infra/docker/restore-drill.yml'];
  const run = spawnSync('docker', ['compose', '-p', PROJECT, ...files, ...args], {
    cwd: REPO,
    encoding: 'utf8',
    input,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, DRILL_API_PORT: PORT },
  });
  if (run.status !== 0) {
    throw new Error(`docker compose ${args.join(' ')} failed:\n${run.stderr}${run.stdout}`);
  }
  return run.stdout;
}

const pg = (...args) => compose(['exec', '-T', 'postgres', ...args]);
const psql = (sql, database = 'paisaroll') =>
  compose(
    [
      'exec',
      '-T',
      'postgres',
      'psql',
      '-U',
      'paisaroll',
      '-d',
      database,
      '-v',
      'ON_ERROR_STOP=1',
      '-qAt',
    ],
    { input: sql },
  ).trim();
const startApi = () => compose(['up', '-d', '--no-deps', '--wait', 'api']);
const stopApi = () => compose(['stop', 'api']);
const job = (name, days) =>
  compose([
    'run',
    '--rm',
    '--no-deps',
    '-T',
    '-e',
    `TEST_CLOCK_OFFSET_DAYS=${days}`,
    'api',
    'dist/jobs.js',
    name,
  ]);

/** Every table with its row count and a checksum of its rows, and every sequence's place. */
function fingerprint() {
  const tables = psql(
    `SELECT format('%I.%I', schemaname, tablename) FROM pg_tables
     WHERE schemaname NOT IN ('pg_catalog', 'information_schema') ORDER BY 1`,
  ).split('\n');
  const rows = tables.map(
    (t) =>
      `SELECT '${t}', count(*), coalesce(md5(string_agg(t::text, E'\\n' ORDER BY t::text)), '-') FROM ${t} t`,
  );
  const sequences = `SELECT schemaname || '.' || sequencename, coalesce(last_value, 0), 'sequence' FROM pg_sequences`;
  const out = psql([...rows, sequences].join('\nUNION ALL ') + ' ORDER BY 1;');
  return new Map(
    out.split('\n').map((line) => {
      const [name, count, sum] = line.split('|');
      return [name, `${count} ${sum}`];
    }),
  );
}

// ---------------------------------------------------------------- Checks

let failed = 0;
function check(what, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) {
    failed += 1;
    console.log(`       wanted ${JSON.stringify(want)}\n       got    ${JSON.stringify(got)}`);
  }
}
const started = Date.now();
const step = (title) =>
  console.log(`\n[${String(Math.round((Date.now() - started) / 1000)).padStart(3)} s] ${title}`);

// ---------------------------------------------------------------- Phones

const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const known = (value) => ({ status: 'known', value });
const none = { status: 'not_applicable' };
const ANSWERS = {
  age: known(25),
  city: known('Mumbai'),
  salary: known(50_000_00),
  extraIncome: known(0),
  expenses: {
    homeBills: known(15_000_00),
    dailyNeeds: known(6_000_00),
    family: known(2_500_00),
    emis: known(0),
    lifestyle: known(5_000_00),
  },
  insurance: { selfHealth: known(true), familyHealth: none, term: none, premium: known(0) },
  emergencyFund: known(0),
  monthlyInvestments: known(0),
};

/** One installed app: its sign-in, its saved entries, its outbox and its place in the pull. */
class Phone {
  constructor(name, number) {
    Object.assign(this, { name, number, deviceId: randomUUID() });
    /** id → { payload, occurredAt, version, deleted } */
    this.entries = new Map();
    this.outbox = [];
    this.cursor = undefined;
    /** What the last sync had to do, for the checks. */
    this.log = [];
  }

  async call(method, path, body, headers = {}) {
    const send = () =>
      fetch(API + path, {
        method,
        headers: {
          ...(this.tokens ? { authorization: `Bearer ${this.tokens.accessToken}` } : {}),
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...headers,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    // The first request after the api restarts can meet a connection it closed: try again, as a phone does.
    const res = await send().catch(send);
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : undefined, headers: res.headers };
  }

  /** The call, which must answer `status`. */
  async must(status, method, path, body, headers) {
    const res = await this.call(method, path, body, headers);
    if (res.status !== status) {
      throw new Error(
        `${this.name}: ${method} ${path} answered ${res.status}, not ${status}: ${JSON.stringify(res.body)}`,
      );
    }
    return res.body;
  }

  async code(purpose) {
    const body = { phone: this.number, deviceId: this.deviceId, ...(purpose ? { purpose } : {}) };
    let res = await this.call('POST', '/auth/otp/send', body);
    if (res.status === 429 && res.body.error.code === 'otp_resend_too_soon') {
      await wait(Number(res.headers.get('retry-after') ?? 30) * 1000 + 500);
      res = await this.call('POST', '/auth/otp/send', body);
    }
    if (res.status !== 202) throw new Error(`${this.name}: no code: ${JSON.stringify(res.body)}`);
    return { otpRequestId: res.body.otpRequestId, code: '246810' }; // compose.yml's test code
  }

  async signIn() {
    this.tokens = undefined;
    const config = await this.must(200, 'GET', '/config');
    const documentVersion = config.consentVersions?.terms_privacy ?? '1.0';
    const body = await this.must(200, 'POST', '/auth/otp/verify', {
      ...(await this.code()),
      phone: this.number,
      device: {
        deviceId: this.deviceId,
        platform: 'android',
        appVersion: '1.0.0',
        model: 'Drill',
        osVersion: '16',
      },
      consents: ['terms_privacy', 'account_updates'].map((type) => ({ type, documentVersion })),
      ageConfirmed: true,
    });
    this.tokens = body.tokens;
    this.userId = body.user.id;
  }

  refresh() {
    return this.call('POST', '/auth/refresh', {
      refreshToken: this.tokens.refreshToken,
      deviceId: this.deviceId,
    });
  }

  async setUp() {
    await this.signIn();
    await this.must(200, 'PUT', '/profile/financial', {
      answers: ANSWERS,
      source: 'quiz',
      baseVersion: null,
    });
    await this.must(200, 'PUT', '/tracker/profile', { salaryDay: 1, balancePaise: 50_000_00 });
  }

  spend(rupees, note) {
    const id = randomUUID();
    const row = {
      payload: {
        type: 'expense',
        amountPaise: rupees * 100,
        category: 'food',
        entryDate: today(),
        source: 'manual',
        note,
      },
      occurredAt: new Date().toISOString(),
    };
    this.entries.set(id, row);
    this.queue('entry.create', id, { payload: row.payload, occurredAt: row.occurredAt });
    return id;
  }

  edit(id, rupees) {
    const row = this.entries.get(id);
    row.payload = { ...row.payload, amountPaise: rupees * 100 };
    this.queue('entry.update', id, {
      baseVersion: row.version,
      payload: { amountPaise: rupees * 100 },
    });
  }

  remove(id) {
    const row = this.entries.get(id);
    row.deleted = true;
    this.queue('entry.delete', id, { baseVersion: row.version });
  }

  queue(op, entityId, rest) {
    this.outbox.push({
      eventId: randomUUID(),
      op,
      entityId,
      occurredAt: new Date().toISOString(),
      ...rest,
    });
  }

  async push() {
    if (this.outbox.length === 0) return;
    const events = this.outbox.splice(0);
    const { results } = await this.must(200, 'POST', '/entries', {
      deviceId: this.deviceId,
      clientTime: new Date().toISOString(),
      outboxOldestAgeSec: 0,
      events,
    });
    for (const [i, r] of results.entries()) {
      if (r.status === 'rejected') throw new Error(`${this.name}: rejected ${JSON.stringify(r)}`);
      this.entries.get(events[i].entityId).version = r.entity.version;
      this.log.push(events[i].op);
    }
  }

  /** Every page from the saved place, or null when the server answers 410. */
  async pull() {
    const seen = new Map();
    let windowStart;
    for (;;) {
      const res = await this.call('GET', `/entries${this.cursor ? `?cursor=${this.cursor}` : ''}`);
      if (res.status === 410) return null;
      if (res.status !== 200) throw new Error(`${this.name}: pull answered ${res.status}`);
      for (const change of res.body.changes) seen.set(change.id, change);
      windowStart ??= res.body.windowStart;
      this.cursor = res.body.nextCursor;
      this.epoch = res.body.syncEpoch;
      if (!res.body.hasMore) return { seen, windowStart };
    }
  }

  /** offline-sync.md: push, pull and, on 410, a full pull and the reconcile of §13. */
  async sync() {
    this.log = [];
    await this.push();
    let pulled = await this.pull();
    if (!pulled) {
      this.log.push('410');
      this.cursor = undefined;
      pulled = await this.pull();
      for (const [id, row] of this.entries) {
        const server = pulled.seen.get(id);
        if (row.deleted && server && !server.deleted) {
          this.queue('entry.delete', id, { baseVersion: server.version });
        } else if (!row.deleted && !server) {
          this.queue('entry.create', id, { payload: row.payload, occurredAt: row.occurredAt });
        }
      }
    }
    for (const [id, change] of pulled.seen) {
      const row = this.entries.get(id);
      if (!row) continue;
      row.version = change.version;
      if (!change.deleted && !row.deleted) row.payload.amountPaise = change.amountPaise;
    }
    await this.push();
  }

  /** What the member sees: live entries by note, coins and streak. */
  async view() {
    const { seen } = await new Reader(this).pull();
    const live = [...seen.values()]
      .filter((e) => !e.deleted)
      .map((e) => `${e.note} ₹${e.amountPaise / 100}`)
      .sort();
    const { balance } = await this.must(200, 'GET', '/coins');
    const { current } = await this.must(200, 'GET', '/streak');
    return { live, balance, streak: current };
  }
}

/** A first pull with the phone's session that leaves its own place alone. */
class Reader extends Phone {
  constructor(phone) {
    super(phone.name, phone.number);
    this.tokens = phone.tokens;
  }
}

// ---------------------------------------------------------------- The drill

const syncEpoch = () =>
  Number(psql(`SELECT values ->> 'sync_epoch' FROM app_config ORDER BY version DESC LIMIT 1;`));
const accountOf = (phone) =>
  psql(`SELECT status || ' ' || (name IS NULL) FROM users WHERE id = '${phone.userId}';`);
const requestsOf = (phone) =>
  psql(
    `SELECT status FROM privacy_requests WHERE user_id = '${phone.userId}' AND kind = 'delete';`,
  );
const apiLogs = () =>
  compose(['logs', 'api', '--no-color', '--no-log-prefix'])
    .split('\n')
    .filter((l) => l.startsWith('{'))
    .map((l) => JSON.parse(l));

async function drill() {
  step('Start Postgres, migrate, start the api');
  compose(['up', '-d', '--wait', 'postgres']);
  compose(['run', '--rm', '--no-deps', '-T', 'migrate']);
  startApi();

  step('Four members use the app');
  const asha = new Phone('Asha (keeps the app open)', '+919000000001');
  const bala = new Phone('Bala (opens it again after the backup)', '+919000000002');
  const chitra = new Phone('Chitra (deleted her account before the backup)', '+919000000003');
  const dev = new Phone('Dev (deletes his after it)', '+919000000004');
  for (const p of [asha, bala, chitra, dev]) await p.setUp();
  const lunch = asha.spend(120, 'lunch');
  const bus = asha.spend(40, 'bus');
  asha.spend(300, 'groceries');
  bala.spend(90, 'breakfast');
  for (const p of [asha, bala]) await p.sync();
  await chitra.must(202, 'POST', '/privacy/delete', await chitra.code('delete'));

  step('Back up: pg_dump at the restore point');
  const before = fingerprint();
  pg('pg_dump', '-U', 'paisaroll', '-d', 'paisaroll', '-Fc', '-f', DUMP);
  const epochBefore = syncEpoch();

  step('Life goes on after the restore point');
  asha.spend(75, 'tea');
  asha.remove(bus);
  await asha.sync();
  const ashaBefore = await asha.view();
  asha.edit(lunch, 150); // an edit after the restore point; the dump has ₹120
  await asha.sync();
  const turned = await bala.refresh();
  bala.tokens = turned.body;
  bala.spend(60, 'juice');
  await bala.sync();
  const balaBefore = await bala.view();
  await dev.must(202, 'POST', '/privacy/delete', await dev.code('delete'));
  job('privacy-requests', PAST_ERASURE);
  check('Chitra’s account was erased on day 30', accountOf(chitra), 'deleted true');

  step('Disaster: the api stops and the database is dropped');
  stopApi();
  psql('DROP DATABASE paisaroll;', 'postgres');

  step('Restore the dump into an empty database (runbook §5 step 3)');
  psql('CREATE DATABASE paisaroll;', 'postgres');
  pg('pg_restore', '-U', 'paisaroll', '-d', 'paisaroll', '--exit-on-error', DUMP);
  const after = fingerprint();
  check(`all ${before.size} tables and sequences came back the same`, [...after], [...before]);

  step('Raise sync_epoch with the reviewed script (step 6), then start the api (step 5)');
  psql(EPOCH_SQL);
  check('sync_epoch is one higher', syncEpoch(), epochBefore + 1);
  startApi();

  step('Phones resync');
  await asha.sync();
  check('Asha’s phone is told to resync, then sends what the restore lost', asha.log, [
    '410',
    'entry.delete',
    'entry.create',
  ]);
  check(
    'Asha sees the entries, coins and streak she had, but the edited ₹150 lunch is ₹120 again',
    await asha.view(),
    ashaBefore,
  );
  await asha.sync();
  check('her next sync is an ordinary one', asha.log, []);

  const old = await bala.refresh();
  check(
    'Bala’s newer sign-in is unknown to the restored database, so the app asks for a code again',
    [old.status, old.body.error?.code],
    [401, 'refresh_invalid'],
  );
  await bala.signIn();
  await bala.sync();
  check('once signed in, the phone resyncs too', bala.log, ['410', 'entry.create']);
  check('Bala sees everything from before', await bala.view(), balaBefore);

  step('Re-apply deletions (runbook §6 step 1)');
  check('Chitra is back, still switched off and waiting', requestsOf(chitra), 'scheduled');
  job('privacy-requests', PAST_ERASURE);
  check('the ordinary job erases Chitra again', accountOf(chitra), 'deleted true');
  check('Dev’s request is lost: it was made after the restore point', requestsOf(dev), '');
  const asked = apiLogs()
    .filter((l) => l.code === 'deletion_scheduled')
    .map((l) => l.user_id);
  check(
    'the api’s log still names the account, so it can be asked for again',
    asked.includes(dev.userId),
    true,
  );
}

const down = () => compose(['down', '-v', '--remove-orphans']);

try {
  down(); // whatever a drill that was cut short left behind
  if (!process.argv.includes('--no-build')) compose(['build', 'api']);
  await drill();
} catch (err) {
  failed += 1;
  console.error(`\n${err instanceof Error ? err.message : err}`);
  try {
    console.error(compose(['logs', 'api', '--no-color', '--no-log-prefix', '--tail', '20']));
  } catch {
    // The api never started.
  }
} finally {
  down();
}
console.log(failed ? `\nrestore drill: ${failed} failed` : '\nrestore drill: every check passed');
process.exit(failed ? 1 : 0);
