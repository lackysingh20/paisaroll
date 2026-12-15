import { TransportError } from './errors';

/** How long to wait for an answer (offline-sync.md §11, Proposed). */
export const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Calls the platform fetch with a URL and plain init rather than a Request object. The app's
 * global fetch is Expo's WinterCG implementation, which rejects Request objects built by another
 * implementation ("Unsupported BodyInit type"); a string body works everywhere.
 *
 * It follows the caller's `signal`, gives up after `timeoutMs` without an answer, and turns any
 * failure to get an answer into a TransportError, so a bug elsewhere is never reported as offline.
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

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener('abort', onAbort);

  try {
    return await globalThis.fetch(request.url, {
      method: request.method,
      headers,
      body,
      signal: controller.signal,
    });
  } catch (cause) {
    throw new TransportError(timedOut ? 'timeout' : signal?.aborted ? 'aborted' : 'network', cause);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
