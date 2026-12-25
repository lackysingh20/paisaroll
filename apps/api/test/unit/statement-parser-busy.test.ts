import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppDeps } from '../../src/core/deps';
import { parseStatement } from '../../src/modules/statements/parser';

/**
 * A parser with every instance busy. Cloud Run holds a request for about 10 seconds and then
 * refuses it with 429, before the parser has seen it (docs/qa/uploads.md).
 */
const RESULT = JSON.parse(
  readFileSync(
    new URL('../../../statement-parser/tests/fixtures/parse-result.json', import.meta.url),
    'utf8',
  ),
) as unknown;

let refusals = 0;
let asked: { requestId: unknown; bytes: number }[] = [];
let server: Server;
let deps: AppDeps;

beforeAll(async () => {
  server = createServer((req, res) => {
    let bytes = 0;
    req.on('data', (chunk: Buffer) => (bytes += chunk.length));
    req.on('end', () => {
      asked.push({ requestId: req.headers['x-request-id'], bytes });
      if (asked.length <= refusals) return res.writeHead(429).end('Rate exceeded.');
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(RESULT));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  deps = {
    config: { statementParserUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}` },
    logger: { warn: () => undefined },
  } as unknown as AppDeps;
});
beforeEach(() => {
  asked = [];
});
afterEach(() => vi.restoreAllMocks());
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const parse = () =>
  parseStatement(deps, {
    file: new Blob(['%PDF-1.7 synthetic']),
    today: '2026-12-06' as never,
    requestId: 'req-12345678',
  });

describe('a parser that is full (429)', () => {
  it('asks again with the same file, and the member gets the pattern', async () => {
    refusals = 2;
    expect(await parse()).toEqual({ ok: true, result: RESULT });
    expect(asked).toHaveLength(3);
    expect(new Set(asked.map((a) => a.requestId))).toEqual(new Set(['req-12345678']));
    expect(asked[0]!.bytes).toBeGreaterThan(0);
    expect(new Set(asked.map((a) => a.bytes)).size).toBe(1);
  });

  it('stops at one deadline for all the tries together: 60 seconds', async () => {
    refusals = Infinity;
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    const deadline = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => timeout(1_500));
    await expect(parse()).rejects.toMatchObject({
      status: 503,
      code: 'statement_parser_unavailable',
    });
    expect(deadline.mock.calls).toEqual([[60_000]]);
    expect(asked.length).toBeGreaterThan(1);
  });
});
