import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

/** Every example in the two OpenAPI documents is a value its own schema accepts. */
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Node = { [key: string]: Json };

const load = (file: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../packages/contracts/openapi/${file}`, import.meta.url),
      'utf8',
    ),
  ) as Node;

/** The schema with the document's components beside it, so its `$ref`s can be followed. */
function check(schema: Json, doc: Node, value: Json) {
  const components = (doc.components as Node | undefined)?.schemas ?? {};
  const local = (node: Json): Json =>
    JSON.parse(JSON.stringify(node).replaceAll('#/components/schemas/', '#/$defs/')) as Json;
  const own = local(schema) as Node;
  delete own.example;
  return z
    .fromJSONSchema({ ...own, $defs: local(components) } as Parameters<typeof z.fromJSONSchema>[0])
    .safeParse(value);
}

/** Every example with the schema it belongs to: on a schema, or on a body or a parameter. */
function examples(node: Json, path = '#'): { at: string; schema: Json; value: Json }[] {
  if (Array.isArray(node)) return node.flatMap((v, i) => examples(v, `${path}/${i}`));
  if (node === null || typeof node !== 'object') return [];
  const isSchemasOwn = /\/properties$/.test(path); // a property could itself be called "example"
  const schema = node.schema ?? node;
  const own: { at: string; schema: Json; value: Json }[] = [];
  if (!isSchemasOwn && 'example' in node) own.push({ at: path, schema, value: node.example! });
  if (!isSchemasOwn && node.examples && typeof node.examples === 'object') {
    for (const [name, e] of Object.entries(node.examples)) {
      const value = Array.isArray(node.examples) ? e : (e as Node).value!;
      own.push({ at: `${path}/examples/${name}`, schema, value });
    }
  }
  return [...own, ...Object.entries(node).flatMap(([k, v]) => examples(v, `${path}/${k}`))];
}

describe.each(['openapi.json', 'admin-openapi.json'])('%s', (file) => {
  const doc = load(file);
  const found = examples(doc);

  it('has examples', () => expect(found.length).toBeGreaterThan(50));

  it('every example is valid against its own schema', () => {
    const wrong = found.flatMap(({ at, schema, value }) => {
      const res = check(schema, doc, value);
      return res.success
        ? []
        : [`${at}: ${JSON.stringify(value)}: ${res.error.issues[0]!.message}`];
    });
    expect(wrong).toEqual([]);
  });
});

it('a wrong example is found, on a property, through a reference and on a body', () => {
  const doc: Node = {
    components: {
      schemas: { Paise: { type: 'integer', minimum: 0 }, Bill: { type: 'object', properties: {} } },
    },
    paths: {
      a: { schema: { type: 'string', pattern: '^\\d+$', example: 'x1' } },
      b: { schema: { $ref: '#/components/schemas/Paise' }, example: 12.5 },
      f: { schema: { type: 'string', format: 'uuid', example: 'not-an-id' } },
      c: { schema: { type: 'integer' }, examples: { good: { value: 1 }, bad: { value: '1' } } },
    },
  };
  const wrong = examples(doc).filter(({ schema, value }) => !check(schema, doc, value).success);
  expect(wrong.map((w) => w.at)).toEqual([
    '#/paths/a/schema',
    '#/paths/b',
    '#/paths/f/schema',
    '#/paths/c/examples/bad',
  ]);
});
