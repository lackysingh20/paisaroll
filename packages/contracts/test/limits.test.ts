import { describe, expect, it } from 'vitest';
import { appRoutes, buildAppOpenApiDocument } from '../src';
import { adminRoutes, buildAdminOpenApiDocument } from '../src/admin';

/**
 * security.md §8: everything a caller can send has a maximum, so a huge value is a 400 at the edge
 * and never reaches the database or the engine. Checked in the generated documents, so the limit is
 * also what the published contract says.
 */
type Schema = Record<string, unknown>;
interface Doc {
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, Schema> };
}
interface Operation {
  parameters?: { in: string; name: string; schema: Schema }[];
  requestBody?: { content: Record<string, { schema: Schema }> };
}

/** Objects whose keys are data. The api's request-size limit bounds them; JSON Schema can't here. */
const OPEN_OBJECTS = new Set([
  // RevenueCat adds fields without notice; only event.id is read.
  'POST /webhooks/revenuecat body',
  'POST /webhooks/revenuecat body.event',
  // The admin api refuses any key without a spec (CONFIG_KEY_SPECS).
  'PUT /admin/config body.flags',
  'PUT /admin/config body.values',
]);

/** Formats whose length is fixed by the format itself. The upload's size is capped by the api. */
const FIXED_FORMATS = new Set(['uuid', 'date-time', 'binary']);

/** `^…$` with no open-ended quantifier matches a limited number of characters. */
function patternIsBounded(pattern: unknown): boolean {
  if (typeof pattern !== 'string' || !/^\^.*\$$/s.test(pattern)) return false;
  const outsideClasses = pattern.replace(/\\./g, 'x').replace(/\[[^\]]*\]/g, 'x');
  return !/[*+]|\{\d+,\}/.test(outsideClasses);
}

function unbounded(doc: Doc): string[] {
  const out = new Set<string>();
  const walk = (raw: Schema, path: string) => {
    const ref = raw.$ref as string | undefined;
    const s = ref ? doc.components.schemas[ref.split('/').pop()!]! : raw;
    for (const key of ['anyOf', 'oneOf', 'allOf']) {
      for (const branch of (s[key] as Schema[] | undefined) ?? []) walk(branch, path);
    }
    if ('enum' in s || 'const' in s) return;
    const types = [s.type].flat();
    if (
      types.includes('string') &&
      !('maxLength' in s) &&
      !FIXED_FORMATS.has(s.format as string) &&
      !patternIsBounded(s.pattern)
    ) {
      out.add(`${path}: string`);
    }
    if (
      (types.includes('integer') || types.includes('number')) &&
      !('maximum' in s || 'exclusiveMaximum' in s)
    ) {
      out.add(`${path}: number`);
    }
    if (types.includes('array')) {
      if (!('maxItems' in s)) out.add(`${path}: array`);
      walk(s.items as Schema, `${path}[]`);
    }
    for (const [name, child] of Object.entries((s.properties as Record<string, Schema>) ?? {})) {
      walk(child, `${path}.${name}`);
    }
    if (s.additionalProperties && typeof s.additionalProperties === 'object') {
      if (!OPEN_OBJECTS.has(path)) out.add(`${path}: open object`);
      walk(s.additionalProperties as Schema, `${path}{}`);
    }
  };
  for (const [path, item] of Object.entries(doc.paths)) {
    for (const [method, op] of Object.entries(item)) {
      const route = `${method.toUpperCase()} ${path}`;
      for (const p of op.parameters ?? []) walk(p.schema, `${route} ${p.in} ${p.name}`);
      for (const media of Object.values(op.requestBody?.content ?? {})) {
        walk(media.schema, `${route} body`);
      }
    }
  }
  return [...out].sort();
}

describe('every string, number and array a caller sends has a maximum (security.md §8)', () => {
  it.each([
    ['app', appRoutes.length, buildAppOpenApiDocument()],
    ['admin', adminRoutes.length, buildAdminOpenApiDocument()],
  ])('%s api', (_name, routes, document) => {
    const doc = document as unknown as Doc;
    expect(Object.values(doc.paths).flatMap((p) => Object.keys(p))).toHaveLength(routes);
    expect(unbounded(doc)).toEqual([]);
  });
});
