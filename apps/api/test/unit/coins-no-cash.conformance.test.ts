/**
 * Lane R conformance, area 3: coins have no cash value, can't be bought with money and are never
 * linked to loans (CLAUDE.md §6 rule 7; CL 14, CL 57). Freezes and themes cost coins only.
 * Maps to docs/qa/conformance/streaks-coins.md.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Obj = { [key: string]: Json };

const load = (file: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../packages/contracts/openapi/${file}`, import.meta.url),
      'utf8',
    ),
  ) as Obj;

/** Every object schema with properties, anywhere in the document, with its path. */
function objects(node: Json, path = '', out: [string, Obj][] = []): [string, Obj][] {
  if (Array.isArray(node)) node.forEach((n) => objects(n, path, out));
  else if (node && typeof node === 'object') {
    const props = node.properties;
    if (props && typeof props === 'object' && !Array.isArray(props)) out.push([path, props]);
    for (const [k, v] of Object.entries(node)) objects(v, `${path}/${k}`, out);
  }
  return out;
}

const MONEY = /paise|rupee|inr|price(?!coins)|amount|cash|value/i;

describe.each(['openapi.json', 'admin-openapi.json'])('%s: coins carry no money', (file) => {
  const doc = load(file);
  const all = objects(doc);
  const coinProps = all.flatMap(([path, props]) =>
    Object.entries(props)
      .filter(([name]) => /coin/i.test(name))
      .map(([name, schema]) => ({ path, name, schema: schema as Obj })),
  );

  it('finds the coin fields', () => {
    expect(coinProps.length).toBeGreaterThan(file === 'openapi.json' ? 5 : 0);
  });

  it('every coin field is a whole count, never named for money', () => {
    for (const { path, name, schema } of coinProps) {
      expect(name, `${path}.${name}`).not.toMatch(/paise|rupee|inr|cash|worth/i);
      const types = [schema.type].flat();
      // A switch such as NotificationPrefs.coinsInvites is a flag, not a count.
      if (schema.type !== undefined && !types.includes('boolean'))
        expect(types, `${path}.${name}`).toContain('integer');
    }
  });

  it('no object that carries coins also carries a money price or value for them', () => {
    const mixed = all
      .filter(([, props]) => Object.keys(props).some((k) => /coin/i.test(k)))
      .flatMap(([path, props]) =>
        Object.keys(props)
          .filter((k) => !/coin/i.test(k) && /price|cash|worth|value(?!s)/i.test(k))
          .map((k) => `${path}.${k}`),
      );
    expect(mixed).toEqual([]);
  });

  it('no route sells coins, freezes or themes for money, or links coins to a loan', () => {
    const paths = Object.keys(doc.paths as Obj);
    expect(paths.filter((p) => /coin.*(buy|purchase|topup|redeem|cash|loan)/i.test(p))).toEqual([]);
    for (const p of paths.filter((x) => /freeze|theme.*purchase/i.test(x))) {
      const ops = Object.values((doc.paths as Obj)[p] as Obj) as Obj[];
      for (const op of ops) {
        const body = JSON.stringify(op.requestBody ?? {});
        expect(body, p).not.toMatch(MONEY);
      }
    }
  });

  it('every described coin count says coins have no cash value', () => {
    for (const { path, name, schema } of coinProps) {
      if (typeof schema.description === 'string' && /coins?\b/i.test(schema.description))
        expect(schema.description, `${path}.${name}`).not.toMatch(/₹|rupee|worth|redeem/i);
    }
  });
});
