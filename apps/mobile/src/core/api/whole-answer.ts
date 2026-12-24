import { TransportError } from './errors';

/**
 * Sends a request and reads its whole answer within `timeoutMs`: an answer can start and then stall,
 * so the headers alone don't stop the clock. Follows the caller's `signal`. Any failure to get the
 * answer becomes a TransportError, so a bug elsewhere is never reported as offline.
 *
 * It doesn't wait for the platform to notice the abort: Expo's fetch reads the body natively, and
 * nothing promises that read ends when the request is cancelled.
 */
export async function wholeAnswer(
  send: (signal: AbortSignal) => Promise<Response>,
  timeoutMs: number,
  signal?: AbortSignal | null,
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const gaveUp = new Promise<never>((_, reject) => {
    controller.signal.addEventListener('abort', () => reject(new Error('gave up')));
  });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener('abort', onAbort);

  const read = async () => {
    const answer = await send(controller.signal);
    const { status, statusText, headers } = answer;
    // `new Response` would take a missing status for 200 OK.
    if (!status) throw new Error('an answer without a status');
    // A 204 may not be given a body, even an empty one.
    return new Response((await answer.text()) || null, { status, statusText, headers });
  };
  try {
    return await Promise.race([read(), gaveUp]);
  } catch (cause) {
    throw new TransportError(timedOut ? 'timeout' : signal?.aborted ? 'aborted' : 'network', cause);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
