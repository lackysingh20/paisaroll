/**
 * Jest uses this instead of expo-sqlite in every test (a `__mocks__` file next to node_modules).
 * It is the part of expo-sqlite's sync API that the app and drizzle-orm use, on Node's built-in
 * `node:sqlite`, so SQL, constraints and transactions are real. Tests reach the helpers through an
 * import (jest.requireMock would load a second copy):
 *   import * as ExpoSQLite from 'expo-sqlite';
 *   const { testing } = ExpoSQLite as unknown as SqliteMock;
 *
 * Databases live in memory for the whole test file, keyed by name, so closing and reopening keeps
 * the data. SQLCipher is simulated: the key set by the first `PRAGMA key` sticks to the file, and
 * a different key makes every read fail with "file is not a database", as it does on a device.
 */

/** The little of `node:sqlite` used here (the app's tsconfig has no Node types). */
interface NodeStatement {
  all(...params: unknown[]): unknown[];
  get(...params: unknown[]): unknown;
  setReturnArrays(enabled: boolean): void;
}
interface NodeDatabase {
  prepare(source: string): NodeStatement;
  exec(source: string): void;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => NodeDatabase;
};

type Params = unknown[] | Record<string, unknown>;

interface StoredFile {
  sqlite: NodeDatabase;
  key: string | null;
}

const files = new Map<string, StoredFile>();
const PRAGMA_KEY = /^\s*PRAGMA\s+key\s*=\s*(.+?);?\s*$/i;

function args(params: Params | undefined): unknown[] {
  if (params === undefined) return [];
  if (!Array.isArray(params)) throw new Error('expo-sqlite mock: only positional params');
  return params.map((p) => (typeof p === 'boolean' ? Number(p) : p));
}

class Statement {
  constructor(
    private readonly db: Database,
    private readonly source: string,
  ) {}

  executeSync(params?: Params) {
    const statement = this.db.prepare(this.source);
    const rows = statement.all(...args(params)) as Record<string, unknown>[];
    const meta = this.db.prepare('SELECT changes() AS c, last_insert_rowid() AS r').get() as {
      c: number;
      r: number;
    };
    return {
      changes: meta.c,
      lastInsertRowId: meta.r,
      getAllSync: () => rows,
      getFirstSync: () => rows[0] ?? null,
    };
  }

  executeForRawResultSync(params?: Params) {
    const statement = this.db.prepare(this.source);
    statement.setReturnArrays(true);
    const rows = statement.all(...args(params)) as unknown as unknown[][];
    return { getAllSync: () => rows, getFirstSync: () => rows[0] ?? null };
  }

  finalizeSync() {}
}

class Database {
  private keyed = false;
  private open = true;

  constructor(
    readonly databasePath: string,
    private readonly file: StoredFile,
  ) {}

  /** Every statement goes through here, so a wrong key or a closed handle fails like a device. */
  prepare(source: string) {
    if (!this.open) throw new Error('Access to closed resource');
    if (this.file.key !== null && !this.keyed) throw new Error('file is not a database');
    return this.file.sqlite.prepare(source);
  }

  execSync(source: string) {
    const pragma = PRAGMA_KEY.exec(source);
    if (pragma) {
      const key = pragma[1]!;
      if (this.file.key === null) this.file.key = key;
      this.keyed = this.file.key === key;
      return;
    }
    if (!this.open) throw new Error('Access to closed resource');
    if (this.file.key !== null && !this.keyed) throw new Error('file is not a database');
    this.file.sqlite.exec(source);
  }

  prepareSync(source: string) {
    return new Statement(this, source);
  }

  runSync(source: string, ...params: unknown[]) {
    return new Statement(this, source).executeSync(params);
  }

  getAllSync<T>(source: string, ...params: unknown[]): T[] {
    return new Statement(this, source).executeSync(params).getAllSync() as T[];
  }

  getFirstSync<T>(source: string, ...params: unknown[]): T | null {
    return (new Statement(this, source).executeSync(params).getFirstSync() as T) ?? null;
  }

  closeSync() {
    this.open = false;
  }

  get isOpen() {
    return this.open;
  }
}

const handles = new Map<string, Database[]>();

export function openDatabaseSync(name: string): Database {
  let file = files.get(name);
  if (!file) {
    file = { sqlite: new DatabaseSync(':memory:'), key: null };
    files.set(name, file);
  }
  const db = new Database(name, file);
  handles.set(name, [...(handles.get(name) ?? []), db]);
  return db;
}

export function deleteDatabaseSync(name: string): void {
  if (handles.get(name)?.some((db) => db.isOpen)) {
    throw new Error(`Unable to delete the database: ${name} is open`);
  }
  if (!files.delete(name)) throw new Error(`Unable to delete the database: ${name} not found`);
  handles.delete(name);
}

export type SqliteMock = typeof import('./expo-sqlite');

/** Test helpers (not in expo-sqlite). */
export const testing = {
  exists: (name: string) => files.has(name),
  names: () => [...files.keys()],
  reset: () => {
    files.clear();
    handles.clear();
  },
};
