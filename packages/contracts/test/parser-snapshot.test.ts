import { z } from '@hono/zod-openapi';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ParseResult, ParserErrorBody } from '../src/internal';

/**
 * The zod mirror against the statement parser's own schemas. `openapi/statement-parser.json` is
 * FastAPI's output; the parser's test (apps/statement-parser/tests/test_contract.py) fails when the
 * parser changes without it, and this test fails when the mirror and the file disagree.
 */

type Schema = Record<string, unknown>;
const snapshot = JSON.parse(
  readFileSync(new URL('../openapi/statement-parser.json', import.meta.url), 'utf8'),
) as { components: { schemas: Record<string, Schema> } };

const SAFE = 2 ** 53 - 1;

/** One line per leaf: path, type, format, enum, bounds, nullability. Titles and texts are ignored. */
function shape(schema: Schema, path = '', out: string[] = []): string[] {
  let node = schema;
  const ref = node.$ref as string | undefined;
  if (ref) node = snapshot.components.schemas[ref.split('/').pop()!]!;
  const anyOf = node.anyOf as Schema[] | undefined;
  if (anyOf) {
    const rest = anyOf.filter((s) => s.type !== 'null');
    const nullable = rest.length < anyOf.length;
    if (rest.length !== 1) throw new Error(`unsupported anyOf at ${path}`);
    return shape(rest[0]!, path + (nullable ? '|null' : ''), out);
  }
  if (Array.isArray(node.type)) {
    // zod writes a nullable scalar as type: ['string', 'null']
    const types = (node.type as string[]).filter((t) => t !== 'null');
    if (types.length !== 1) throw new Error(`unsupported type list at ${path}`);
    return shape({ ...node, type: types[0] }, `${path}|null`, out);
  }
  if (node.type === 'object') {
    const required = new Set((node.required as string[] | undefined) ?? []);
    for (const [key, child] of Object.entries(node.properties as Record<string, Schema>)) {
      shape(child, `${path}.${key}${required.has(key) ? '' : '?'}`, out);
    }
    return out;
  }
  if (node.type === 'array') {
    const max = node.maxItems === undefined ? '' : ` maxItems=${String(node.maxItems)}`;
    return shape(node.items as Schema, `${path}[]${max}`, out);
  }
  const parts = [String(node.type)];
  if (node.format) parts.push(`format=${String(node.format)}`);
  else if (node.pattern) parts.push(`pattern=${String(node.pattern)}`);
  if (node.enum) parts.push(`enum=${[...(node.enum as string[])].sort().join(',')}`);
  for (const bound of ['minimum', 'maximum'] as const) {
    const v = node[bound] as number | undefined;
    if (v !== undefined && Math.abs(v) < SAFE) parts.push(`${bound}=${v}`);
  }
  out.push(`${path}: ${parts.join(' ')}`);
  return out;
}

const mirror = (s: z.ZodType) => shape(z.toJSONSchema(s, { io: 'output' }) as Schema).sort();
const parser = (name: string) => shape(snapshot.components.schemas[name]!).sort();

describe('statement parser mirror matches the parser', () => {
  it('ParseResult: every field, type, enum, bound and null', () => {
    expect(mirror(ParseResult)).toEqual(parser('ParseResult'));
  });

  it('error body: the same closed list of codes', () => {
    expect(mirror(ParserErrorBody)).toEqual(parser('ErrorBody'));
  });

  it('sees the fields the api relies on', () => {
    const lines = parser('ParseResult').join('\n');
    for (const field of [
      '.transactions[].kind|null: string enum=card_payment,cash,savings,self_transfer,spend',
      '.bills[].key: string',
      '.pattern.monthly_totals[].partial: boolean',
      '.pattern.average_monthly_debit_paise: integer',
    ]) {
      expect(lines).toContain(field);
    }
  });
});
