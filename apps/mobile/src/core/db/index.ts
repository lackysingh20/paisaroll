import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { deleteDatabaseSync, openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import { createMMKV, type MMKV } from 'react-native-mmkv';

import { loadDatabaseKey } from './key';
import migrations from './migrations';
import * as schema from './schema';

export * from './schema';
export { DB_KEY } from './key';

export type LocalDb = ExpoSQLiteDatabase<typeof schema> & { $client: SQLiteDatabase };

export interface OpenedDatabase {
  db: LocalDb;
  /**
   * True when the file couldn't be opened with the key (lost with the Keychain) and was started
   * again empty: unsynced changes are gone and a full sync follows (offline-sync.md §12).
   */
  reset: boolean;
  close: () => void;
}

/** Which user's database is on this phone: a user id, not personal data. */
const OWNER = 'owner';
let storage: MMKV | undefined;
const meta = () => (storage ??= createMMKV({ id: 'paisaroll.db' }));

const fileName = (userId: string) => `user-${userId}.db`;

function deleteQuietly(name: string): void {
  try {
    deleteDatabaseSync(name);
  } catch {
    // Nothing to delete.
  }
}

/** SQLite's words for a file this key doesn't fit, or a damaged one: no later try can read it. */
const UNREADABLE = /not a database|malformed/;

/**
 * Opens and unlocks the file, or null when it can't be read with this key. Any other error (the disk,
 * memory, a lock) may pass, so it is thrown and the file stays: it can hold unsent changes.
 */
function unlock(name: string, key: string): SQLiteDatabase | null {
  const client = openDatabaseSync(name);
  try {
    // A raw 256-bit key (hex we made), so SQLCipher skips key derivation.
    client.execSync(`PRAGMA key = "x'${key}'";`);
    client.execSync('SELECT count(*) FROM sqlite_master;');
    return client;
  } catch (e) {
    client.closeSync();
    if (!UNREADABLE.test(String(e))) throw e;
    return null;
  }
}

/**
 * Opens the signed-in user's encrypted database (offline-sync.md §3): one SQLCipher file per user,
 * keyed from secure storage. If another user's database is on the phone, it is deleted first (§12).
 */
export async function openUserDatabase(userId: string): Promise<OpenedDatabase> {
  const owner = meta().getString(OWNER);
  if (owner && owner !== userId) deleteQuietly(fileName(owner));
  meta().set(OWNER, userId);

  const name = fileName(userId);
  const key = await loadDatabaseKey();
  let client = unlock(name, key);
  const reset = client === null;
  if (!client) {
    deleteQuietly(name);
    client = unlock(name, key);
    if (!client) throw new Error('The local database could not be opened.');
  }

  const opened = client;
  try {
    const db = drizzle(opened, { schema }) as LocalDb;
    await migrate(db, migrations);
    db.insert(schema.syncMeta).values({ id: 1, userId }).onConflictDoNothing().run();
    return { db, reset, close: () => opened.closeSync() };
  } catch (e) {
    opened.closeSync(); // storage full: a later try opens it, or a sign-out deletes it
    throw e;
  }
}

/** After a voluntary sign-out: the user's data leaves this phone (offline-sync.md §12). */
export function deleteUserDatabase(userId: string): void {
  deleteQuietly(fileName(userId));
  if (meta().getString(OWNER) === userId) meta().remove(OWNER);
}
