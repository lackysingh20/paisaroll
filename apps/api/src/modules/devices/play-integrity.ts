import type { AttestationResult } from './attestation';

/**
 * Android Play Integrity, standard requests (developer.android.com/google/play/integrity/standard).
 * The token is decoded by Google: POST playintegrity.googleapis.com/v1/{package}:decodeIntegrityToken,
 * authorised with the service account's token from the Cloud Run metadata server (no SDK).
 */
const SCOPE = 'https://www.googleapis.com/auth/playintegrity';
/** PROPOSED: the verdict must be at most 2 minutes old. */
export const MAX_VERDICT_AGE_MS = 2 * 60 * 1000;
const TIMEOUT_MS = 5000;

export interface PlayIntegrityOptions {
  packageName: string;
  /** Staging accepts builds not installed from Play (UNRECOGNIZED_VERSION); prod does not. */
  acceptUnrecognizedApp: boolean;
  fetchFn: typeof fetch;
  accessToken: () => Promise<string>;
  now?: () => number;
}

interface TokenPayload {
  requestDetails?: { requestPackageName?: string; requestHash?: string; timestampMillis?: string };
  appIntegrity?: { appRecognitionVerdict?: string };
  deviceIntegrity?: { deviceRecognitionVerdict?: string[] };
}

export function createPlayIntegrityVerifier(options: PlayIntegrityOptions) {
  const now = options.now ?? Date.now;
  return {
    async verify(token: string, challenge: string): Promise<AttestationResult> {
      let payload: TokenPayload | undefined;
      try {
        const res = await options.fetchFn(
          `https://playintegrity.googleapis.com/v1/${options.packageName}:decodeIntegrityToken`,
          {
            method: 'POST',
            headers: {
              authorization: `Bearer ${await options.accessToken()}`,
              'content-type': 'application/json',
            },
            body: JSON.stringify({ integrity_token: token }),
            signal: AbortSignal.timeout(TIMEOUT_MS),
          },
        );
        // 400 means Google could not decode the token: a forged or garbled token fails.
        if (res.status === 400) return 'failed';
        if (!res.ok) return 'unverified';
        payload = ((await res.json()) as { tokenPayloadExternal?: TokenPayload })
          .tokenPayloadExternal;
      } catch {
        return 'unverified';
      }
      return judge(payload, challenge, options, now());
    },
  };
}

export function judge(
  payload: TokenPayload | undefined,
  challenge: string,
  options: Pick<PlayIntegrityOptions, 'packageName' | 'acceptUnrecognizedApp'>,
  nowMs: number,
): AttestationResult {
  const details = payload?.requestDetails;
  const issued = Number(details?.timestampMillis);
  const appVerdict = payload?.appIntegrity?.appRecognitionVerdict;
  const deviceVerdicts = payload?.deviceIntegrity?.deviceRecognitionVerdict ?? [];
  const appOk =
    appVerdict === 'PLAY_RECOGNIZED' ||
    (options.acceptUnrecognizedApp && appVerdict === 'UNRECOGNIZED_VERSION');
  const ok =
    details?.requestPackageName === options.packageName &&
    details.requestHash === challenge &&
    Number.isFinite(issued) &&
    Math.abs(nowMs - issued) <= MAX_VERDICT_AGE_MS &&
    appOk &&
    deviceVerdicts.includes('MEETS_DEVICE_INTEGRITY');
  return ok ? 'passed' : 'failed';
}

/** Access token for the Cloud Run service account, cached until a minute before it expires. */
export function metadataAccessToken(fetchFn: typeof fetch) {
  let cached: { token: string; expiresAt: number } | undefined;
  return async () => {
    if (cached && cached.expiresAt > Date.now()) return cached.token;
    const res = await fetchFn(
      `http://metadata.google.internal/computeMetadata/v1/instance/service-account/token?scopes=${encodeURIComponent(SCOPE)}`,
      { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    if (!res.ok) throw new Error(`metadata token: status ${res.status}`);
    const body = (await res.json()) as { access_token: string; expires_in: number };
    cached = { token: body.access_token, expiresAt: Date.now() + (body.expires_in - 60) * 1000 };
    return cached.token;
  };
}
