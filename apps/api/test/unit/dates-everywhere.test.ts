import { schema } from '@paisaroll/db';
import { is } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Every date the api stores or returns is either an instant (UTC in storage, an offset in JSON) or
 * an IST calendar date, and its name says which.
 */
/** Names of instants: createdAt, readyBy, availableUntil, scheduledFor, dueAt, asOf, serverTime. */
const INSTANT_NAME = /(At|AtCorrected|By|Until|For|Time|asOf)$|^at$/;
/** Names of calendar dates: entryDate, expiresOn, lastLoggedDay, cycleStart, weekEnding, newDate. */
const DATE_NAME =
  /(Date|On|Day|Start|End|Ending|Since|periodFrom|periodTo)$|^(day|date|on|start|end|from|to)$/;
/** Calendar dates whose names say something else, kept because the app already reads them. */
const NAMED_OTHERWISE = ['effectiveFrom', 'lateEntriesUntil'];
/** The reminder's time of day in IST, on no date. */
const TIME_OF_DAY = 'dailyTime';
/** The rate limiter's own instant: never returned. */
const INTERNAL_INSTANT = 'rate_limits.windowStart';

const columns = (Object.values(schema) as unknown[])
  .filter((t): t is PgTable => is(t, PgTable))
  .flatMap((t) => {
    const { name, columns: cols } = getTableConfig(t);
    // The TypeScript names, which are what the code reads.
    const keys = new Map(Object.entries(t).map(([k, v]) => [v, k]));
    return cols.map((c) => ({ at: `${name}.${c.name}`, key: keys.get(c)!, type: c.getSQLType() }));
  });

describe('stored', () => {
  it('every instant has a time zone', () => {
    const times = columns.filter((c) => c.type.startsWith('time') && c.key !== TIME_OF_DAY);
    expect(times.length).toBeGreaterThan(40);
    expect(times.filter((c) => c.type !== 'timestamp with time zone')).toEqual([]);
  });

  it('every calendar date is named as one, and no instant is', () => {
    const wrong = columns.filter(
      (c) =>
        (c.type === 'date' && !DATE_NAME.test(c.key) && !NAMED_OTHERWISE.includes(c.key)) ||
        (c.type.startsWith('timestamp') && c.at !== INTERNAL_INSTANT && !INSTANT_NAME.test(c.key)),
    );
    expect(wrong).toEqual([]);
  });
});

type Json = Record<string, unknown>;
/** Every string in a response that is a date: where it is, its name and its kind. */
function dateFields(file: string) {
  const doc = JSON.parse(
    readFileSync(
      new URL(`../../../../packages/contracts/openapi/${file}`, import.meta.url),
      'utf8',
    ),
  ) as {
    paths: Record<string, Record<string, { operationId: string; responses: Json }>>;
    components: { schemas: Record<string, Json> };
  };
  const out: { at: string; name: string; kind: 'instant' | 'date' | 'untyped' }[] = [];
  const walk = (node: unknown, at: string, name: string, seen: readonly string[]) => {
    if (!node || typeof node !== 'object') return;
    const s = node as Json;
    if (typeof s['$ref'] === 'string') {
      const ref = s['$ref'].split('/').pop()!;
      if (!seen.includes(ref)) walk(doc.components.schemas[ref], at, name, [...seen, ref]);
      return;
    }
    if ([s['type']].flat().includes('string')) {
      if (s['format'] === 'date-time') out.push({ at, name, kind: 'instant' });
      else if (s['pattern'] === '^\\d{4}-\\d{2}-\\d{2}$') out.push({ at, name, kind: 'date' });
      else if (!s['enum'] && name !== TIME_OF_DAY && /(At|On|Date|Day|Until|Time)$/.test(name))
        out.push({ at, name, kind: 'untyped' });
    }
    for (const [key, v] of Object.entries((s['properties'] as Json) ?? {}))
      walk(v, `${at}.${key}`, key, seen);
    walk(s['items'], `${at}[]`, name, seen);
    walk(s['additionalProperties'], `${at}{}`, name, seen);
    for (const k of ['anyOf', 'oneOf', 'allOf'])
      for (const v of (s[k] as unknown[]) ?? []) walk(v, at, name, seen);
  };
  for (const methods of Object.values(doc.paths))
    for (const op of Object.values(methods))
      for (const [status, res] of Object.entries(op.responses))
        for (const c of Object.values(((res as Json)['content'] ?? {}) as Record<string, Json>))
          walk(c['schema'], `${op.operationId} ${status}`, '', []);
  return out;
}

describe.each(['openapi.json', 'admin-openapi.json'])('returned: %s', (file) => {
  it('every date is an instant with an offset or a calendar date, and is named as what it is', () => {
    const fields = dateFields(file);
    expect(fields.length).toBeGreaterThan(20);
    const wrong = fields.filter((f) =>
      f.kind === 'instant'
        ? !INSTANT_NAME.test(f.name)
        : f.kind === 'date'
          ? !DATE_NAME.test(f.name) && !NAMED_OTHERWISE.includes(f.name)
          : true,
    );
    expect(wrong).toEqual([]);
  });
});
