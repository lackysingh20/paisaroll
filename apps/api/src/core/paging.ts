import { errors } from './errors';

export interface PageRequest {
  cursor?: string | undefined;
  limit: number;
}

/**
 * One page of a list small enough to read whole (api.md rule 9). The list is put in the order of
 * `keyOf`, part by part and each part `asc` or `desc`; the cursor is the last row's key, so rows
 * that arrive or go between pages never make another row skip or repeat. A forged cursor is a 400.
 */
export function pageOfList<Row>(
  rows: readonly Row[],
  page: PageRequest,
  order: readonly ('asc' | 'desc')[],
  keyOf: (row: Row) => readonly string[],
): { rows: Row[]; nextCursor: string | null } {
  const compare = (a: readonly string[], b: readonly string[]) => {
    for (const [i, way] of order.entries()) {
      const d = a[i]!.localeCompare(b[i]!);
      if (d !== 0) return way === 'asc' ? d : -d;
    }
    return 0;
  };
  const after = page.cursor === undefined ? null : decode(page.cursor, order.length);
  const left = rows
    .map((row) => ({ row, key: keyOf(row) }))
    .filter(({ key }) => after === null || compare(key, after) > 0)
    .sort((a, b) => compare(a.key, b.key));
  const kept = left.slice(0, page.limit);
  return {
    rows: kept.map(({ row }) => row),
    nextCursor: left.length > page.limit ? encode(kept.at(-1)!.key) : null,
  };
}

const encode = (key: readonly string[]) => Buffer.from(JSON.stringify(key)).toString('base64url');

function decode(cursor: string, parts: number): string[] {
  try {
    const key: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (Array.isArray(key) && key.length === parts && key.every((p) => typeof p === 'string')) {
      return key as string[];
    }
  } catch {
    // fall through
  }
  throw errors.invalidRequest();
}
