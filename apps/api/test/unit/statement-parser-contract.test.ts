import { ErrorCode } from '@paisaroll/contracts';
import { ParseResult, ParserErrorCode } from '@paisaroll/contracts/internal';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppDeps } from '../../src/core/deps';
import { AppError } from '../../src/core/errors';
import { statementErrors } from '../../src/modules/statements/errors';
import { parseStatement } from '../../src/modules/statements/parser';

/**
 * The statements module against WS5's parser contract (statement-parser.md), without a database:
 * a real parser output (synthetic statement) and every error code the parser can send. Both come
 * from apps/statement-parser/tests/fixtures, which the parser's tests keep current.
 */

const fixture = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../statement-parser/tests/fixtures/${name}`, import.meta.url),
      'utf8',
    ),
  ) as unknown;

/** The parser's status and message for each code (app/errors.py), kept current by the parser's tests. */
const PARSER_ERRORS = fixture('parse-errors.json') as Record<
  string,
  { status: number; message: string }
>;
/** The parser's own request and server errors aren't the user's to fix: a 503 (parser.ts). */
const SERVICE_SIDE = new Set(['invalid_request', 'internal_error']);

/** A real parser output, kept current by apps/statement-parser/tests/test_contract_outputs.py. */
const FIXTURE = fixture('parse-result.json');

let reply: { status: number; body: unknown } = { status: 200, body: FIXTURE };
let server: Server;
let deps: AppDeps;

beforeAll(async () => {
  server = createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.writeHead(reply.status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(reply.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  deps = {
    config: { statementParserUrl: `http://127.0.0.1:${port}` },
    logger: { warn: () => undefined },
  } as unknown as AppDeps;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const parse = () =>
  parseStatement(deps, {
    file: new Blob(['%PDF-1.7 synthetic']),
    today: '2026-12-06' as never,
    requestId: 'req-12345678',
  });

describe('statement parser contract (statement-parser.md)', () => {
  it('reads a real parser output with the shared mirror, unchanged', async () => {
    expect(ParseResult.parse(FIXTURE)).toEqual(FIXTURE); // no field dropped, renamed or retyped
    reply = { status: 200, body: FIXTURE };
    expect(await parse()).toEqual({ ok: true, result: FIXTURE });
  });

  it('knows every error code the parser can send', () => {
    expect(Object.keys(PARSER_ERRORS).sort()).toEqual([...ParserErrorCode.options].sort());
  });

  it.each(ParserErrorCode.options.filter((code) => !SERVICE_SIDE.has(code)))(
    'passes %s on with the parser’s own words, under a contract error code',
    async (code) => {
      const { status, message } = PARSER_ERRORS[code]!;
      reply = { status, body: { code, message } };
      const outcome = await parse();
      expect(outcome).toEqual({ ok: false, code, message });
      if (outcome.ok) return;
      const error = statementErrors.parser(outcome.code, outcome.message);
      expect(ErrorCode.options).toContain(error.code);
      expect([error.code, error.status, error.message]).toEqual([
        `statement_${code}`,
        code === 'too_large' ? 413 : 422,
        message,
      ]);
    },
  );

  it.each([...SERVICE_SIDE])(
    'answers %s from the parser with 503 parser_unavailable',
    async (code) => {
      const { status, message } = PARSER_ERRORS[code]!;
      reply = { status, body: { code, message } };
      const error = await parse().catch((e: unknown) => e);
      expect(error).toBeInstanceOf(AppError);
      expect([(error as AppError).status, (error as AppError).code]).toEqual([
        503,
        'statement_parser_unavailable',
      ]);
    },
  );
});
