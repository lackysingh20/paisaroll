/**
 * Calls the platform fetch with a URL and plain init rather than a Request object. The app's
 * global fetch is Expo's WinterCG implementation, which rejects Request objects built by another
 * implementation ("Unsupported BodyInit type"); a string body works everywhere.
 */
export async function platformFetch(request: Request): Promise<Response> {
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key] = value;
  });
  return globalThis.fetch(request.url, {
    method: request.method,
    headers,
    body: hasBody ? await request.text() : undefined,
  });
}
