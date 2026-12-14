import type { Db } from '@paisaroll/db';
import {
  createAttestationVerifier,
  type AttestationVerifier,
} from '../modules/devices/attestation';
import { createOtpSender, type OtpSender } from '../modules/auth/otp-sender';
import { systemClock, type Clock } from './clock';
import {
  createKeyHasher,
  createMarkerHasher,
  createOtpHasher,
  createPhoneCipher,
  createPhoneHasher,
  type KeyHasher,
  type MarkerHasher,
  type OtpHasher,
  type PhoneCipher,
  type PhoneHasher,
} from './crypto';
import type { AdminConfig, ApiConfig, JobsConfig } from './env';
import { createJwt, type Jwt } from './jwt';
import type { Logger } from './logger';

/** Everything a request handler needs, built once per process (or per test). */
export interface AppDeps {
  config: ApiConfig;
  db: Db;
  clock: Clock;
  logger: Logger;
  jwt: Jwt;
  phoneCipher: PhoneCipher;
  phoneHash: PhoneHasher;
  otpHasher: OtpHasher;
  keyHash: KeyHasher;
  markerHash: MarkerHasher;
  otpSender: OtpSender;
  attestation: AttestationVerifier;
}

export function buildDeps(options: {
  config: ApiConfig;
  db: Db;
  logger: Logger;
  clock?: Clock;
  otpSender?: OtpSender;
  attestation?: AttestationVerifier;
}): AppDeps {
  const { config } = options;
  const clock = options.clock ?? systemClock;
  return {
    config,
    db: options.db,
    clock,
    logger: options.logger,
    jwt: createJwt({ current: config.keys.jwt, previous: config.keys.jwtPrevious, clock }),
    phoneCipher: createPhoneCipher(config.keys.phoneEncryption),
    phoneHash: createPhoneHasher(config.keys.phoneHmac),
    otpHasher: createOtpHasher(config.keys.otpHmac),
    keyHash: createKeyHasher(config.keys.phoneHmac),
    markerHash: createMarkerHasher(config.keys.phoneHmac),
    otpSender: options.otpSender ?? createOtpSender(config),
    attestation: options.attestation ?? createAttestationVerifier(config),
  };
}

/** What a scheduled job needs: no JWT, OTP or provider adapters (WS4 `secret_env.jobs`). */
export interface JobDeps {
  config: JobsConfig;
  db: Db;
  clock: Clock;
  logger: Logger;
  phoneCipher: PhoneCipher;
  phoneHash: PhoneHasher;
  markerHash: MarkerHasher;
}

export function buildJobDeps(options: {
  config: JobsConfig;
  db: Db;
  logger: Logger;
  clock?: Clock;
}): JobDeps {
  const { config } = options;
  return {
    config,
    db: options.db,
    clock: options.clock ?? systemClock,
    logger: options.logger,
    phoneCipher: createPhoneCipher(config.keys.phoneEncryption),
    phoneHash: createPhoneHasher(config.keys.phoneHmac),
    markerHash: createMarkerHasher(config.keys.phoneHmac),
  };
}

/**
 * What admin-api handlers get from WS2 (WS10 request R-2). WS10 adds its IAP verifier to make its
 * `AdminDeps`. No JWT, OTP or provider adapters.
 */
export interface AdminBaseDeps {
  db: Db;
  clock: Clock;
  logger: Logger;
  phoneCipher: PhoneCipher;
  phoneHash: PhoneHasher;
}

export function buildAdminDeps(options: {
  config: Pick<AdminConfig, 'keys'>;
  db: Db;
  logger: Logger;
  clock?: Clock;
}): AdminBaseDeps {
  const { keys } = options.config;
  return {
    db: options.db,
    clock: options.clock ?? systemClock,
    logger: options.logger,
    phoneCipher: createPhoneCipher(keys.phoneEncryption),
    phoneHash: createPhoneHasher(keys.phoneHmac),
  };
}
