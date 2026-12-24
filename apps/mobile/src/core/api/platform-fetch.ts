import { wholeAnswer } from './whole-answer';

/** How long to wait for a whole answer, body included (offline-sync.md §11, Proposed). */
export const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Calls the platform fetch with a URL and plain init rather than a Request object. The app's
 * global fetch is Expo's WinterCG implementation, which rejects Request objects built by another
 * implementation ("Unsupported BodyInit type"); a string body works everywhere.
 *
 * It follows the caller's `signal` and gives up after `timeoutMs` without a whole answer
 * (`wholeAnswer`).
 */
export async function platformFetch(
  request: Request,
  signal?: AbortSignal | null,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key] = value;
  });
  const body = hasBody ? await request.text() : undefined;

  return wholeAnswer(
    (upTo) =>
      globalThis.fetch(request.url, { method: request.method, headers, body, signal: upTo }),
    timeoutMs,
    signal,
  );
}
