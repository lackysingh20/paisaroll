/**
 * Google credentials from the Cloud Run metadata server: the service account's access token and
 * email. No client library (no new dependency).
 */
const METADATA =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default';
const TIMEOUT_MS = 5000;

export const CLOUD_PLATFORM_SCOPE = 'https://www.googleapis.com/auth/cloud-platform';

/** Access token for the service account, cached until a minute before it expires. */
export function metadataAccessToken(fetchFn: typeof fetch, scope: string) {
  let cached: { token: string; expiresAt: number } | undefined;
  return async () => {
    if (cached && cached.expiresAt > Date.now()) return cached.token;
    const res = await fetchFn(`${METADATA}/token?scopes=${encodeURIComponent(scope)}`, {
      headers: { 'Metadata-Flavor': 'Google' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`metadata token: status ${res.status}`);
    const body = (await res.json()) as { access_token: string; expires_in: number };
    cached = { token: body.access_token, expiresAt: Date.now() + (body.expires_in - 60) * 1000 };
    return cached.token;
  };
}

/** The service account's email, read once. */
export function metadataServiceAccountEmail(fetchFn: typeof fetch) {
  let cached: string | undefined;
  return async () => {
    if (cached) return cached;
    const res = await fetchFn(`${METADATA}/email`, {
      headers: { 'Metadata-Flavor': 'Google' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`metadata email: status ${res.status}`);
    cached = (await res.text()).trim();
    return cached;
  };
}
