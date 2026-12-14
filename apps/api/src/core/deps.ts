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
import { createSmsSender, type SmsSender } from './sms';
import { createGcsExportStore, type ExportStore } from './storage';

/** The live export store when a bucket is configured; none otherwise (WS4 W3). */
function exportStoreFor(bucket: string | undefined): ExportStore | null {
  return bucket ? createGcsExportStore({ bucket }) : null;
}

/**
 * N05, the deletion notice (WS6 Q3 ruling): WS6's `sendDeletionNotice` from its notifications
 * module, called after a deletion starts. Until it is wired, the default logs that nothing went.
 */
export type DeletionNotice = (
  deps: AppDeps,
  userId: string,
  details: { scheduledFor: Date },
) => Promise<void>;

const unwiredDeletionNotice: DeletionNotice = async (deps, userId) => {
  deps.logger.warn(
    { code: 'deletion_notice_unwired', user_id: userId },
    'deletion notice (N05) not sent: no sender wired yet',
  );
};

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
  exportStore: ExportStore | null;
  smsSender: SmsSender;
  deletionNotice: DeletionNotice;
}

export function buildDeps(options: {
  config: ApiConfig;
  db: Db;
  logger: Logger;
  clock?: Clock;
  otpSender?: OtpSender;
  attestation?: AttestationVerifier;
  exportStore?: ExportStore | null;
  smsSender?: SmsSender;
  deletionNotice?: DeletionNotice;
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
    exportStore:
      options.exportStore !== undefined
        ? options.exportStore
        : exportStoreFor(config.exportsBucket),
    smsSender: options.smsSender ?? createSmsSender(config.sms),
    deletionNotice: options.deletionNotice ?? unwiredDeletionNotice,
  };
}

/**
 * What a scheduled job needs (WS4 `secret_env.jobs`): no JWT or OTP keys, and no sign-in code
 * adapters. The SMS sender is for WS6's dispatcher (N05 held over quiet hours).
 */
export interface JobDeps {
  config: JobsConfig;
  db: Db;
  clock: Clock;
  logger: Logger;
  phoneCipher: PhoneCipher;
  phoneHash: PhoneHasher;
  markerHash: MarkerHasher;
  exportStore: ExportStore | null;
  smsSender: SmsSender;
  /** N04 "Your data is ready" (notifications.md). A no-op until WS6's notifications module lands. */
  exportReadyNotice: (userId: string, exportId: string) => Promise<void>;
}

export function buildJobDeps(options: {
  config: JobsConfig;
  db: Db;
  logger: Logger;
  clock?: Clock;
  exportStore?: ExportStore | null;
  exportReadyNotice?: JobDeps['exportReadyNotice'];
  smsSender?: SmsSender;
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
    exportStore:
      options.exportStore !== undefined
        ? options.exportStore
        : exportStoreFor(config.exportsBucket),
    smsSender: options.smsSender ?? createSmsSender(config.sms),
    exportReadyNotice: options.exportReadyNotice ?? (async () => {}),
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
