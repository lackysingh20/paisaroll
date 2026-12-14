import { errors } from '../core/errors';

/**
 * Keyset paging for the admin lists. A cursor is the last row's sort key, base64url-encoded JSON;
 * clients treat it as opaque (`Cursor` in the contract). Each part is checked against a pattern
 * before it reaches SQL, so a forged cursor is a 400, never a 500.
 */
export function encodeCursor(parts: readonly string[]): string {
  return Buffer.from(JSON.stringify(parts)).toString('base64url');
}

export function decodeCursor(cursor: string, patterns: readonly RegExp[]): string[] {
  let parts: unknown;
  try {
    parts = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw errors.invalidRequest();
  }
  if (
    !Array.isArray(parts) ||
    parts.length !== patterns.length ||
    !parts.every((p, i) => typeof p === 'string' && patterns[i]!.test(p))
  ) {
    throw errors.invalidRequest();
  }
  return parts as string[];
}

/** Postgres `timestamptz::text`, kept as text so microseconds survive the round trip. */
export const PG_TIMESTAMP = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{1,6})?[+-]\d{2}(:\d{2})?$/;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One page: fetch `limit + 1` rows, return `limit`, and a cursor when more remain. */
export function pageOf<Row, Item>(
  rows: Row[],
  limit: number,
  toItem: (row: Row) => Item,
  keyOf: (row: Row) => string[],
) {
  const more = rows.length > limit;
  const kept = more ? rows.slice(0, limit) : rows;
  const last = kept.at(-1);
  return {
    items: kept.map(toItem),
    nextCursor: more && last ? encodeCursor(keyOf(last)) : null,
  };
}
