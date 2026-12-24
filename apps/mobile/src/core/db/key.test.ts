/**
 * The key of the phone's encrypted database (offline-sync.md §3, §12): made once, kept in secure
 * storage, and what happens to the database when the key, or the file, can't be read.
 */
import * as SecureStore from 'expo-secure-store';
import * as ExpoSQLite from 'expo-sqlite';

import type { SqliteMock } from '../../../__mocks__/expo-sqlite';

import { loadDeviceId } from '@/core/api/device';
import { fakeServer, resetPhones, spend, startPhone } from '@/core/outbox/testing/sync-harness';

import { DB_KEY, openUserDatabase, snapshots } from '.';

const { testing } = ExpoSQLite as unknown as SqliteMock;
const secure = jest.mocked(SecureStore);
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const FILE = `user-${USER}.db`;

const keep = async () => {
  const opened = await openUserDatabase(USER);
  opened.db
    .insert(snapshots)
    .values({ key: 'coins', value: { balance: 5 }, fetchedAt: 1 })
    .run();
  opened.close();
};
const open = async () => {
  const opened = await openUserDatabase(USER);
  const kept = opened.db.select().from(snapshots).all().length;
  opened.close();
  return { reset: opened.reset, kept };
};

beforeAll(() => loadDeviceId());
beforeEach(async () => {
  await resetPhones();
  testing.reset();
  await SecureStore.deleteItemAsync(DB_KEY);
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

const savedKeys = () => secure.setItemAsync.mock.calls.filter(([name]) => name === DB_KEY);

describe('the key', () => {
  it('is made once, saved in secure storage before the file is made with it', async () => {
    const order: string[] = [];
    const save = secure.setItemAsync.getMockImplementation()!;
    secure.setItemAsync.mockImplementationOnce(async (...args) => {
      order.push(testing.exists(FILE) ? 'file first' : 'key first');
      return save(...args);
    });
    await keep();
    await open();
    await open();
    expect(order).toEqual(['key first']);
    expect(savedKeys()).toHaveLength(1);
  });

  it('is one key when the database is opened twice at once', async () => {
    const opened = await Promise.all([openUserDatabase(USER), openUserDatabase(USER)]);
    expect(savedKeys()).toHaveLength(1);
    expect(opened.map((o) => o.reset)).toEqual([false, false]);
    opened.forEach((o) => o.close());
    expect(await open()).toMatchObject({ reset: false });
  });

  it('survives an app update: the new version opens the same file with it', async () => {
    await keep();
    const key = await SecureStore.getItemAsync(DB_KEY);
    let updated!: Promise<string>;
    jest.isolateModules(() => {
      jest.doMock('expo-secure-store', () => SecureStore);
      updated = jest.requireActual<typeof import('./key')>('./key').loadDatabaseKey();
    });
    expect(await updated).toBe(key);
    expect(await open()).toEqual({ reset: false, kept: 1 });
  });

  it('that can’t be read just now (a locked phone) leaves the database alone', async () => {
    await keep();
    secure.getItemAsync.mockRejectedValueOnce(new Error('User interaction is not allowed'));
    await expect(openUserDatabase(USER)).rejects.toThrow();
    expect(savedKeys()).toHaveLength(1);
    expect(await open()).toEqual({ reset: false, kept: 1 });
  });

  it('that can’t be saved makes no database, and the next try works', async () => {
    secure.setItemAsync.mockRejectedValueOnce(new Error('Keychain full'));
    await expect(openUserDatabase(USER)).rejects.toThrow();
    expect(testing.exists(FILE)).toBe(false);
    expect(await open()).toEqual({ reset: false, kept: 0 });
  });
});

describe('a file that can’t be opened', () => {
  /** The next opening of the file fails as SQLite says it. */
  function failOnce(message: string) {
    const real = ExpoSQLite.openDatabaseSync;
    jest.spyOn(ExpoSQLite, 'openDatabaseSync').mockImplementationOnce((name) => {
      const client = real(name);
      const exec = client.execSync.bind(client);
      client.execSync = (sql) => {
        if (sql.startsWith('SELECT')) throw new Error(message);
        exec(sql);
      };
      return client;
    });
  }

  it.each([
    'Error code 5: database is locked',
    'Error code 10: disk I/O error',
    'Error code 7: out of memory',
  ])('for a passing reason is kept, with its unsent changes: %s', async (message) => {
    await keep();
    failOnce(message);
    await expect(openUserDatabase(USER)).rejects.toThrow();
    expect(await open()).toEqual({ reset: false, kept: 1 });
  });

  it.each([
    'Error code 26: file is not a database',
    'Error code 11: database disk image is malformed',
  ])('for good is started again: %s', async (message) => {
    await keep();
    failOnce(message);
    expect(await open()).toEqual({ reset: true, kept: 0 });
  });
});

it('a lost key: the database is built again from the server', async () => {
  const now = () => Date.parse('2026-12-10T06:30:00.000Z');
  const server = fakeServer({ now });
  const before = await startPhone({ server, file: USER, now, wait: () => {} });
  before.store.createEntry(spend(10_000, '2026-12-10'));
  await before.drain();
  before.kill();

  await SecureStore.deleteItemAsync(DB_KEY);
  expect(await open()).toEqual({ reset: true, kept: 0 });
  const after = await startPhone({ server, file: USER, now, wait: () => {} });
  const shown = () =>
    after.store.listEntries({ from: '2026-12-01', to: '2026-12-31' }).map((e) => e.amountPaise);
  expect(shown()).toEqual([]);
  await after.drain();
  expect(shown()).toEqual([10_000]);
  expect(server.live()).toHaveLength(1);
  after.kill();
});
