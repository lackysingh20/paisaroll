import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import { errorFields } from '../../core/logger';
import { AUTH_LIMITS } from '../../core/policy';
import { enforceLimit } from '../../core/rate-limit';
import { consentVersions, type ConsentTypeName } from '../config/config-service';
import {
  checkGrantVersions,
  recordConsents,
  REQUIRED_AT_SIGNUP,
  type ConsentGrantInput,
} from '../consents/consent-service';
import type { AttestationProvider, AttestationResult } from '../devices/attestation';
import { activateDevice, recordAttestation, type DeviceInput } from '../devices/device-service';
import { createUser, findReferrer, findUserByPhoneHmac, toMe } from '../users/user-service';
import { checkCode, type Outcome } from './otp-service';
import { createSession } from './session-service';

export interface VerifyInput {
  otpRequestId: string;
  phone: string;
  code: string;
  device: DeviceInput & {
    attestation?: { provider: AttestationProvider; token: string } | undefined;
  };
  consents: ConsentGrantInput[];
  referralCode?: string | undefined;
}

/**
 * POST /auth/otp/verify. Creates the user on first sign-in (with the two required consents and a
 * referral code), makes this install the one active device, and opens a new session family.
 * Attestation runs after the commit: its result is stored but never blocks sign-in (V1).
 */
export async function verifyOtp(deps: AppDeps, input: VerifyInput, ctx: { ip: string | null }) {
  const now = deps.clock.now();
  const phoneHmac = deps.phoneHash(input.phone);

  await enforceLimit(
    deps.db,
    deps.clock,
    `verify:device:${deps.keyHash(input.device.deviceId)}`,
    AUTH_LIMITS.verifyPerDevice,
  );
  if (ctx.ip) {
    await enforceLimit(
      deps.db,
      deps.clock,
      `verify:ip:${deps.keyHash(ctx.ip)}`,
      AUTH_LIMITS.verifyPerIp,
    );
  }

  // Only types the user answered need a live version; existing users may send none.
  const versions =
    input.consents.length > 0
      ? await consentVersions(deps.db)
      : ({} as Record<ConsentTypeName, string>);

  const outcome = await deps.db.transaction(
    async (tx): Promise<Outcome<Awaited<ReturnType<typeof signIn>>>> => {
      const check = await checkCode(deps, tx, {
        otpRequestId: input.otpRequestId,
        phoneHmac,
        purpose: 'login',
        code: input.code,
        installId: input.device.deviceId,
      });
      if (!check.ok) return check;
      return { ok: true, value: await signIn() };

      async function signIn() {
        let user = await findUserByPhoneHmac(tx, phoneHmac);
        const isNewUser = !user;
        if (isNewUser) {
          const given = new Set(input.consents.map((g) => g.type));
          if (!REQUIRED_AT_SIGNUP.every((t) => given.has(t))) throw errors.consentsRequired();
        }
        checkGrantVersions(input.consents, versions, 400);

        if (!user) {
          user = await createUser(
            tx,
            {
              phone: input.phone,
              phoneHmac,
              referredBy: await findReferrer(tx, input.referralCode),
              at: now,
            },
            deps.phoneCipher,
          );
        }
        await recordConsents(
          tx,
          user.id,
          input.consents.map((g) => ({ ...g, status: 'granted' as const })),
          {
            installId: input.device.deviceId,
            appVersion: input.device.appVersion,
            ip: ctx.ip,
            at: now,
          },
        );
        const deviceRowId = await activateDevice(tx, user.id, input.device, now);
        const tokens = await createSession(deps, tx, {
          userId: user.id,
          deviceRowId,
          installId: input.device.deviceId,
          at: now,
        });
        return { user, isNewUser, tokens, deviceRowId };
      }
    },
  );
  if (!outcome.ok) throw outcome.error;

  const { user, isNewUser, tokens, deviceRowId } = outcome.value;
  const attestation = await attest(deps, input, deviceRowId);
  deps.logger.info(
    { code: 'signed_in', user_id: user.id, new_user: isNewUser, attestation },
    'signed in',
  );
  return { tokens, user: toMe(user, deps.phoneCipher), isNewUser };
}

async function attest(
  deps: AppDeps,
  input: VerifyInput,
  deviceRowId: string,
): Promise<AttestationResult> {
  const given = input.device.attestation;
  if (!given) return 'unverified';
  let result: AttestationResult;
  try {
    result = await deps.attestation.verify({
      provider: given.provider,
      token: given.token,
      platform: input.device.platform,
      challenge: input.otpRequestId,
    });
  } catch (err) {
    deps.logger.warn(
      { code: 'attestation_error', ...errorFields(err) },
      'attestation check failed to run',
    );
    result = 'unverified';
  }
  await recordAttestation(deps.db, deviceRowId, result, deps.clock.now());
  return result;
}
