/**
 * A phone with last week's app updates to today's (offline-sync.md §16 scenario 21): the database is
 * the one that version made (testing/last-week.ts), with changes the server never got.
 */
import * as SecureStore from 'expo-secure-store';
import * as ExpoSQLite from 'expo-sqlite';
import { createMMKV } from 'react-native-mmkv';

import type { SqliteMock } from '../../../__mocks__/expo-sqlite';

import { fakeServer, startPhone, type SyncEvent } from '@/core/outbox/testing/sync-harness';

import migrations from './migrations';
import { LAST_WEEK, LAST_WEEK_USER as USER } from './testing/last-week';
import { SHIPPED } from './testing/shipped-migrations';

const { testing } = ExpoSQLite as unknown as SqliteMock;

const KEY = 'ab'.repeat(32);
const at = (utc: string) => Date.parse(`${utc}Z`);
let clock: number;

/** Last week's file on this phone, and the server as that phone's syncs left it. */
async function lastWeek() {
  await SecureStore.setItemAsync('paisaroll.dbkey.v1', KEY);
  createMMKV({ id: 'paisaroll.db' }).set('owner', USER);
  const file = ExpoSQLite.openDatabaseSync(`user-${USER}.db`);
  file.execSync(`PRAGMA key = "x'${KEY}'";`);
  file.execSync(
    'CREATE TABLE __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric);',
  );
  for (const statement of SHIPPED[0]!.sql.split('--> statement-breakpoint'))
    file.execSync(statement);
  file.execSync(
    `INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('', ${SHIPPED[0]!.when});`,
  );
  for (const row of LAST_WEEK) file.execSync(row);
  const query = file.prepareSync(
    'SELECT event_id, entity_id, op, payload, occurred_at FROM outbox WHERE attempts > 0 ORDER BY seq',
  );
  const sent = query.executeSync().getAllSync() as Record<string, string | number>[];
  file.closeSync();

  const server = fakeServer({ now: () => clock });
  for (const row of sent) {
    clock = Number(row.occurred_at);
    const event = {
      eventId: row.event_id,
      entityId: row.entity_id,
      op: row.op,
      occurredAt: new Date(clock).toISOString(),
      payload: JSON.parse(String(row.payload)),
    } as SyncEvent;
    await server.fetch(
      new Request('https://api.test/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientTime: new Date(clock).toISOString(), events: [event] }),
      }),
    );
  }
  server.requests.length = 0;
  clock = at('2026-12-19T12:00:00'); // the update
  return server;
}
const open = (server: { fetch: (r: Request) => Promise<Response> }) =>
  startPhone({ server, file: USER, now: () => clock, wait: (until) => (clock = until) });
const amounts = (phone: Awaited<ReturnType<typeof open>>) =>
  phone.store
    .listEntries({ from: '2026-10-01', to: '2026-12-31' })
    .map((e) => [e.amountPaise, e.note, e.category, e.syncState]);

/** Newest day first. 3000 was deleted offline; 6000 was refused. */
const SHOWN = (waiting: string) => [
  [9_000, null, null, waiting],
  [8_800, null, 'food', waiting],
  [7_000, 'lunch', 'food', waiting],
  [4_000, null, 'food', 'synced'],
  [2_000, 'auto', 'transport', waiting],
  [1_100, 'chai', 'food', waiting],
  [5_000, null, 'food', 'synced'],
  [6_000, null, 'food', 'rejected'],
];

beforeEach(() => testing.reset());
afterEach(() => {
  migrations.journal.entries = migrations.journal.entries.filter((e) => e.tag !== '0099_next');
  delete (migrations.migrations as Record<string, string>).m0099;
});

/** A schema change on top, as a coming version would have. */
function withNextMigration() {
  migrations.journal.entries.push({
    idx: 99,
    version: '6',
    when: 1_900_000_000_000,
    tag: '0099_next',
    breakpoints: true,
  });
  (migrations.migrations as Record<string, string>).m0099 =
    "ALTER TABLE `entries` ADD `added_later` text;\n--> statement-breakpoint\nUPDATE `entries` SET `added_later` = 'x';";
}

describe.each([
  ['tonight’s app', () => undefined],
  ['a version with one more migration', withNextMigration],
])('last week’s phone opened by %s', (_, version) => {
  it('offline: everything is there', async () => {
    const server = await lastWeek();
    version();
    server.always(() => 'network');
    const phone = await open(server);
    expect(amounts(phone)).toEqual(SHOWN('pending'));
    expect(phone.store.status()).toMatchObject({ pending: 8, rejected: 1, stuck: 0 });
    expect(phone.store.isNoSpendMarked('2026-12-19')).toBe(true);
    expect(phone.store.snapshot('coins')!.value).toEqual({ balance: 40, nextExpiry: null });
    await phone.engine.sync();
    expect(amounts(phone)).toEqual(SHOWN('pending'));
    phone.kill();
  });

  it('online: each waiting change syncs once', async () => {
    const server = await lastWeek();
    version();
    const phone = await open(server);
    expect(await phone.drain()).toEqual({ state: 'done' });
    expect(phone.store.status()).toMatchObject({ pending: 0, rejected: 1, stuck: 0 });
    expect(amounts(phone)).toEqual(SHOWN('synced'));
    expect(
      server.live().map((e) => [e.fields.amountPaise, e.fields.note ?? null, e.version]),
    ).toEqual([
      [1_000 + 100, 'chai', 2],
      [2_000, 'auto', 2],
      [4_000, null, 1],
      [5_000, null, 1],
      [7_000, 'lunch', 2], // its answer was lost last week: not added again
      [8_800, null, 1],
      [9_000, null, 1],
    ]);
    expect([...server.marks.keys()]).toEqual(['2026-12-19']);
    phone.kill();
  });
});

it('the phone dies at any step of the first launch: the next one has everything', async () => {
  withNextMigration();
  const server = await lastWeek();
  server.always(() => 'network');
  const native = ExpoSQLite.openDatabaseSync;
  let died = 0;
  for (let step = 1; step < 200; step += 1) {
    // Every statement of opening the file counts, the migration's too.
    let left = step;
    let processEnds = () => {};
    const spy = jest.spyOn(ExpoSQLite, 'openDatabaseSync').mockImplementation((...args) => {
      const client = native(...args);
      const exec = client.execSync.bind(client);
      // SQLite undoes a transaction its process or connection left open; the stand-in doesn't. On a
      // new connection, because the app may have closed this one.
      processEnds = () => {
        const next = native(...args);
        try {
          next.execSync(`PRAGMA key = "x'${KEY}'";`);
          next.execSync('ROLLBACK');
        } catch {
          // None was open.
        }
        next.closeSync();
      };
      const dying =
        <A extends unknown[], R>(run: (...a: A) => R) =>
        (...a: A): R => {
          left -= 1;
          if (left <= 0) throw new Error('killed');
          return run(...a);
        };
      client.execSync = dying(exec);
      client.prepareSync = dying(client.prepareSync.bind(client)) as typeof client.prepareSync;
      return client;
    });
    const opened = await open(server).catch(() => null);
    spy.mockRestore();
    if (opened) {
      opened.kill();
      break;
    }
    died += 1;
    processEnds();
    const phone = await open(server);
    expect(amounts(phone)).toEqual(SHOWN('pending'));
    phone.kill();
    testing.reset();
    await lastWeek();
  }
  expect(died).toBeGreaterThan(5);
});
