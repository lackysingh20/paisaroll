import { getTableConfig } from 'drizzle-orm/sqlite-core';
import * as SecureStore from 'expo-secure-store';
import * as ExpoSQLite from 'expo-sqlite';

import type { SqliteMock } from '../../../__mocks__/expo-sqlite';

import { deleteUserDatabase, openUserDatabase } from '.';
import { DB_KEY } from './key';
import { entries, outbox, snapshots, syncMeta } from './schema';

// The __mocks__ stand-in, with its test helpers.
const { testing } = ExpoSQLite as unknown as SqliteMock;

const ASHA = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const RAVI = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8ea0';
const fileOf = (userId: string) => `user-${userId}.db`;

beforeEach(async () => {
  testing.reset();
  await SecureStore.deleteItemAsync(DB_KEY);
});

describe('openUserDatabase', () => {
  it('opens one encrypted file per user, keyed from secure storage, migrated', async () => {
    const opened = await openUserDatabase(ASHA);
    expect(opened.reset).toBe(false);
    expect(testing.names()).toEqual([fileOf(ASHA)]);
    const key = await SecureStore.getItemAsync(DB_KEY);
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(DB_KEY, key, {
      keychainAccessible: 'this-device-only',
    });
    expect(opened.db.select().from(syncMeta).all()).toEqual([
      expect.objectContaining({ id: 1, userId: ASHA, pullCursor: null }),
    ]);
    opened.close();
  });

  it('has every column the Drizzle schema declares (migrations are not stale)', async () => {
    const opened = await openUserDatabase(ASHA);
    for (const table of [entries, outbox, syncMeta, snapshots]) {
      const { name, columns } = getTableConfig(table);
      const actual = opened.db.$client
        .getAllSync<{ name: string }>(`PRAGMA table_info(${name})`)
        .map((c) => c.name);
      expect(actual.sort()).toEqual(columns.map((c) => c.name).sort());
    }
    opened.close();
  });

  it('keeps the data when the same user opens it again', async () => {
    const first = await openUserDatabase(ASHA);
    first.db
      .insert(snapshots)
      .values({ key: 'streak', value: { current: 3 }, fetchedAt: 1 })
      .run();
    first.close();
    const again = await openUserDatabase(ASHA);
    expect(again.reset).toBe(false);
    expect(again.db.select().from(snapshots).all()).toHaveLength(1);
    again.close();
  });

  it("deletes the previous user's database before another user's opens (offline-sync §12)", async () => {
    (await openUserDatabase(ASHA)).close();
    const ravi = await openUserDatabase(RAVI);
    expect(testing.names()).toEqual([fileOf(RAVI)]);
    ravi.close();
  });

  it('starts empty and says so when the key is lost (offline-sync §12)', async () => {
    const first = await openUserDatabase(ASHA);
    first.db
      .insert(snapshots)
      .values({ key: 'coins', value: { balance: 5 }, fetchedAt: 1 })
      .run();
    first.close();
    await SecureStore.deleteItemAsync(DB_KEY); // e.g. the Keychain didn't come back
    const after = await openUserDatabase(ASHA);
    expect(after.reset).toBe(true);
    expect(after.db.select().from(snapshots).all()).toEqual([]);
    expect(after.db.select().from(syncMeta).all()).toHaveLength(1);
    after.close();
  });
});

describe('deleteUserDatabase', () => {
  it("removes the user's file, and is quiet when there is none", async () => {
    (await openUserDatabase(ASHA)).close();
    deleteUserDatabase(ASHA);
    expect(testing.exists(fileOf(ASHA))).toBe(false);
    expect(() => deleteUserDatabase(ASHA)).not.toThrow();
  });
});
