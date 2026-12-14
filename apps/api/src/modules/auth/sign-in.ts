import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import { errorFields } from '../../core/logger';
import { ATTESTATION_POLICY, AUTH_LIMITS } from '../../core/policy';
import { enforceLimit } from '../../core/rate-limit';
import { consentVersions, type ConsentTypeName } from '../config/config-service';
import {
  ASKED_AT_SIGNUP,
  checkGrantVersions,
  recordConsents,
  REQUIRED_AT_SIGNUP,
  type ConsentGrantInput,
} from '../consents/consent-service';
import type { AttestationProvider, AttestationResult } from '../devices/attestation';
import { activateDevice, recordAttestation, type DeviceInput } from '../devices/device-service';
import { createUser, findReferrer, findUserByPhoneHmac, loadMe } from '../users/user-service';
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
  ageConfirmed?: true | undefined;
  referralCode?: string | undefined;
}

export interface VerifyContext {
  ip: string | null;
  requestId: string;
}

/**
 * POST /auth/otp/verify. Creates the user on first sign-in (with the required consents, the 18+
 * tick and a referral code), makes this install the one active device, and opens a new session
 * family. Consents, the tick and the invite code are ignored for existing users. An account
 * waiting for deletion signs in as usual and gets `deletionScheduledFor` (conflict-log 62).
 * Attestation runs after the commit: its result is stored but never blocks sign-in (V1).
 */
export async function verifyOtp(deps: AppDeps, input: VerifyInput, ctx: VerifyContext) {
  const now = deps.clock.now();
  const phoneHmac = deps.phoneHash(input.phone);

  // The sign-up screen asks only for these; anything else is a client bug, refused before the
  // code is touched so it stays usable.
  if (input.consents.some((g) => !ASKED_AT_SIGNUP.includes(g.type))) {
    throw errors.invalidRequest();
  }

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
        // A deleted account's phone_hmac was replaced at erasure, so the number finds no user
        // and signs up afresh (retention.md §7.3).
        let user = await findUserByPhoneHmac(tx, phoneHmac);
        const isNewUser = !user;
        if (!user) {
          // Throwing rolls back the transaction, so the code stays usable for the second verify.
          const given = new Set(input.consents.map((g) => g.type));
          if (!REQUIRED_AT_SIGNUP.every((t) => given.has(t))) throw errors.consentsRequired();
          if (input.ageConfirmed !== true) throw errors.ageConfirmationRequired();
          checkGrantVersions(input.consents, versions, 400);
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
          await recordConsents(
            tx,
            user.id,
            input.consents.map((g) => ({ ...g, status: 'granted' as const })),
            {
              installId: input.device.deviceId,
              appVersion: input.device.appVersion,
              ip: ctx.ip,
              at: now,
              actor: 'user',
              surface: 'app',
              requestId: ctx.requestId,
            },
          );
        }
        const deviceRowId = await activateDevice(tx, user.id, input.device, now);
        const tokens = await createSession(deps, tx, {
          userId: user.id,
          deviceRowId,
          installId: input.device.deviceId,
          at: now,
        });
        const me = await loadMe(tx, deps.phoneCipher, user);
        return { user, me, isNewUser, tokens, deviceRowId };
      }
    },
  );
  if (!outcome.ok) throw outcome.error;

  const { user, me, isNewUser, tokens, deviceRowId } = outcome.value;
  const attestation = await attest(deps, input, deviceRowId);
  deps.logger.info(
    { code: 'signed_in', user_id: user.id, new_user: isNewUser, attestation },
    'signed in',
  );
  return { tokens, user: me, isNewUser };
}

/**
 * Checks the attestation token and stores the result, within a time budget. Nothing here can
 * fail or hold up sign-in: an error, or a provider slower than the budget, leaves the device
 * "unverified", and a late answer is dropped.
 */
async function attest(
  deps: AppDeps,
  input: VerifyInput,
  deviceRowId: string,
): Promise<AttestationResult> {
  const given = input.device.attestation;
  if (!given) return 'unverified';
  let timer: NodeJS.Timeout | undefined;
  const budget = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), ATTESTATION_POLICY.budgetMs);
  });
  try {
    const verdict = await Promise.race([
      deps.attestation.verify({
        provider: given.provider,
        token: given.token,
        platform: input.device.platform,
        challenge: input.otpRequestId,
      }),
      budget,
    ]);
    if (verdict === 'timeout') {
      deps.logger.warn({ code: 'attestation_timeout' }, 'attestation check ran out of time');
      return 'unverified';
    }
    await recordAttestation(deps.db, deviceRowId, verdict, deps.clock.now());
    return verdict;
  } catch (err) {
    deps.logger.warn(
      { code: 'attestation_error', ...errorFields(err) },
      'attestation check failed to run',
    );
    return 'unverified';
  } finally {
    clearTimeout(timer);
  }
}
