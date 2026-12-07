import type { ApiConfig, AppEnv } from '../../core/env';
import { createAppAttestVerifier } from './app-attest';
import { createPlayIntegrityVerifier, metadataAccessToken } from './play-integrity';

/**
 * Device attestation (master plan §6 Device integrity; auth-sessions §3). The result is stored on
 * `devices` and feeds referral fraud checks (WS6) and SMS-pumping defence. It never blocks
 * sign-in in V1.
 *
 * The challenge is the OTP request id the server issued at send time:
 * - Play Integrity: the app passes it as the standard request's `requestHash`.
 * - App Attest: the app attests its key with clientDataHash = SHA-256(otpRequestId).
 */
export type AttestationResult = 'passed' | 'failed' | 'unverified';
export type AttestationProvider = 'play_integrity' | 'app_attest';

export interface AttestationInput {
  provider: AttestationProvider;
  token: string;
  platform: 'android' | 'ios';
  challenge: string;
}

export interface AttestationVerifier {
  verify(input: AttestationInput): Promise<AttestationResult>;
}

/** Verdict on demand: token "pass" passes, "fail" fails, anything else is unverified. */
export class TestAttestationVerifier implements AttestationVerifier {
  constructor(appEnv: AppEnv) {
    if (appEnv !== 'local' && appEnv !== 'test') {
      throw new Error(`The test attestation adapter is refused when APP_ENV is ${appEnv}`);
    }
  }

  async verify({ token }: AttestationInput): Promise<AttestationResult> {
    if (token === 'pass') return 'passed';
    if (token === 'fail') return 'failed';
    return 'unverified';
  }
}

export const APP_PACKAGE = 'com.paisaroll.app';

export function createAttestationVerifier(
  config: ApiConfig,
  fetchFn: typeof fetch = fetch,
): AttestationVerifier {
  if (config.providers === 'test') return new TestAttestationVerifier(config.appEnv);
  const play = createPlayIntegrityVerifier({
    packageName: APP_PACKAGE,
    acceptUnrecognizedApp: config.appEnv !== 'prod',
    fetchFn,
    accessToken: metadataAccessToken(fetchFn),
  });
  const appAttest = config.appleTeamId
    ? createAppAttestVerifier({
        appId: `${config.appleTeamId}.${APP_PACKAGE}`,
        allowDevelopment: config.appEnv !== 'prod',
      })
    : null;
  return {
    async verify(input) {
      // A token from the other platform's provider is a failed check, not a crash.
      if (input.provider === 'play_integrity') {
        return input.platform === 'android' ? play.verify(input.token, input.challenge) : 'failed';
      }
      if (input.platform !== 'ios') return 'failed';
      return appAttest ? appAttest.verify(input.token, input.challenge) : 'unverified';
    },
  };
}
