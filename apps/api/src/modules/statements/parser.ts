import { ParseResult, ParserErrorBody, ParserErrorCode } from '@paisaroll/contracts/internal';
import type { LocalDate } from '@paisaroll/engine';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import type { AppDeps } from '../../core/deps';
import { statementErrors } from './errors';

/**
 * WS5's statement parser (statement-parser.md, `POST /v1/parse`). The PDF goes from this request's
 * memory to the parser and is never written anywhere. On Cloud Run the parser only accepts the api
 * service account, so the call carries an identity token from the metadata server.
 */

/** The parser's response, from the shared mirror of its schemas (contracts `internal/parser`). */
export type ParsedStatement = ParseResult;

const FAILURES = [
  'not_pdf',
  'unreadable',
  'password_required',
  'password_incorrect',
  'too_large',
  'too_short',
  'no_transactions',
  'unsupported_layout',
] as const;
export type ParserFailure = (typeof FAILURES)[number];
/** Refusals the user can act on. `invalid_request` and `internal_error` are ours: a 503. */
const ParserError = ParserErrorBody.extend({
  code: ParserErrorCode.extract(FAILURES),
  message: z.string().min(1),
});

export type ParseOutcome =
  { ok: true; result: ParsedStatement } | { ok: false; code: ParserFailure; message: string };

/**
 * The parser's own first check (statement-parser `check_is_pdf`): `%PDF-` anywhere in the first
 * 1024 bytes, never the file name or declared type. Done here too, so a file that isn't a PDF
 * doesn't use up one of the day's uploads (owner 2026-12-12).
 */
export async function looksLikePdf(file: Blob): Promise<boolean> {
  return Buffer.from(await file.slice(0, 1024).arrayBuffer()).includes('%PDF-');
}

/**
 * For all the tries together. A parse stops at 20 s (statement-parser.md, PROPOSED); the rest is for
 * waiting behind other uploads. The app waits longer than this (its UPLOAD_TIMEOUT_MS).
 */
const PARSE_TIMEOUT_MS = 60_000;
/** Between tries when every parser instance is busy. Cloud Run has held the request about 10 s. */
const BUSY_PAUSE_MS = 1_000;
const METADATA_IDENTITY =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity';

async function identityToken(audience: string): Promise<string | null> {
  if (!audience.startsWith('https://')) return null; // local Compose and tests
  const res = await fetch(`${METADATA_IDENTITY}?audience=${encodeURIComponent(audience)}`, {
    headers: { 'Metadata-Flavor': 'Google' },
    signal: AbortSignal.timeout(2_000),
  });
  if (!res.ok) throw new Error(`metadata server answered ${res.status}`);
  return res.text();
}

/**
 * Parses one statement. A parser refusal comes back as `ok: false` with its own message; an
 * unreachable parser, or one answering outside its contract, is a 503. Logs never carry the file,
 * the password or any statement content.
 */
export async function parseStatement(
  deps: AppDeps,
  input: { file: Blob; password?: string; today: LocalDate; requestId: string },
): Promise<ParseOutcome> {
  const base = deps.config.statementParserUrl;
  if (!base) throw statementErrors.parserUnavailable();
  const form = new FormData();
  form.set('file', input.file, 'statement.pdf');
  if (input.password) form.set('password', input.password);
  form.set('today', input.today);
  const requestId = /^[A-Za-z0-9._-]{8,64}$/.test(input.requestId) ? input.requestId : randomUUID();

  let status: number;
  let body: unknown;
  try {
    const token = await identityToken(base);
    const signal = AbortSignal.timeout(PARSE_TIMEOUT_MS);
    const send = () =>
      fetch(new URL('/v1/parse', base), {
        method: 'POST',
        body: form,
        headers: {
          'x-request-id': requestId,
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        signal,
      });
    let res = await send();
    // Cloud Run's answer when the parser is full. The parser hasn't seen the file and never sends 429.
    while (res.status === 429) {
      await res.body?.cancel();
      await sleep(BUSY_PAUSE_MS, undefined, { signal });
      res = await send();
    }
    status = res.status;
    body = await res.json().catch(() => null);
  } catch (err) {
    deps.logger.warn(
      { code: 'statement_parser_unreachable', errorType: (err as Error).name },
      'statement parser unreachable',
    );
    throw statementErrors.parserUnavailable();
  }

  if (status === 200) {
    const parsed = ParseResult.safeParse(body);
    if (parsed.success) return { ok: true, result: parsed.data };
  } else {
    const refused = ParserError.safeParse(body);
    if (refused.success) return { ok: false, ...refused.data };
  }
  deps.logger.warn(
    { code: 'statement_parser_bad_answer', status },
    'statement parser answered outside its contract',
  );
  throw statementErrors.parserUnavailable();
}
