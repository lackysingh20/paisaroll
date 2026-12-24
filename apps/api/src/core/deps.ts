import type { Db } from '@paisaroll/db';
import {
  createAttestationVerifier,
  type AttestationVerifier,
} from '../modules/devices/attestation';
import { createOtpSender, type OtpSender } from '../modules/auth/otp-sender';
import { sendDeletionNotice } from '../modules/notifications/deletion-notice';
import { sendExportReadyNotice } from '../modules/notifications/export-ready-notice';
import { offsetClock, systemClock, type Clock } from './clock';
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
import { WEB_CODE_POLICY } from './policy';
import { createSmsSender, type SmsSender } from './sms';
import { createGcsExportStore, type ExportStore } from './storage';
import { createPostHogEraser, type AnalyticsEraser } from './analytics-eraser';

/** The phone cipher: writes with the current key, and during a rotation still reads the old one. */
const phoneCipherFor = (keys: AdminConfig['keys']): PhoneCipher =>
  createPhoneCipher(
    keys.phoneEncryption,
    keys.phoneEncryptionPrevious ? [keys.phoneEncryptionPrevious] : [],
  );

/** The live export store when a bucket is configured; none otherwise (WS4 W3). */
function exportStoreFor(bucket: string | undefined): ExportStore | null {
  return bucket ? createGcsExportStore({ bucket }) : null;
}

/**
 * N05, the deletion notice (WS6 Q3 ruling): WS6's `sendDeletionNotice` from its notifications
 * module, called after a deletion starts.
 */
export type DeletionNotice = (
  deps: AppDeps,
  userId: string,
  details: { scheduledFor: Date },
) => Promise<void>;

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
  /** How long the web deletion page's code request takes to answer (`WEB_CODE_POLICY`). */
  webCodeAnswerMs: number;
}

/** The real clock, or the test clock when TEST_CLOCK_OFFSET_DAYS is set (test adapters only). */
const clockFor = (days: number | null): Clock => (days === null ? systemClock : offsetClock(days));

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
  webCodeAnswerMs?: number;
}): AppDeps {
  const { config } = options;
  const clock = options.clock ?? clockFor(config.testClockOffsetDays);
  return {
    config,
    db: options.db,
    clock,
    logger: options.logger,
    jwt: createJwt({ current: config.keys.jwt, previous: config.keys.jwtPrevious, clock }),
    phoneCipher: phoneCipherFor(config.keys),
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
    deletionNotice: options.deletionNotice ?? sendDeletionNotice,
    webCodeAnswerMs: options.webCodeAnswerMs ?? WEB_CODE_POLICY.answerMs,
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
  /** N04 "Your data is ready" (notifications.md): WS6's `sendExportReadyNotice` by default. */
  exportReadyNotice: (userId: string, exportId: string) => Promise<void>;
  /** Deletes the member's analytics at erasure (CL 107 E38); null until PostHog is configured. */
  analyticsEraser: AnalyticsEraser | null;
}

export function buildJobDeps(options: {
  config: JobsConfig;
  db: Db;
  logger: Logger;
  clock?: Clock;
  exportStore?: ExportStore | null;
  exportReadyNotice?: JobDeps['exportReadyNotice'];
  smsSender?: SmsSender;
  analyticsEraser?: AnalyticsEraser | null;
}): JobDeps {
  const { config, db } = options;
  const clock = options.clock ?? clockFor(config.testClockOffsetDays);
  return {
    config,
    db,
    clock,
    logger: options.logger,
    phoneCipher: phoneCipherFor(config.keys),
    phoneHash: createPhoneHasher(config.keys.phoneHmac),
    markerHash: createMarkerHasher(config.keys.phoneHmac),
    exportStore:
      options.exportStore !== undefined
        ? options.exportStore
        : exportStoreFor(config.exportsBucket),
    smsSender: options.smsSender ?? createSmsSender(config.sms),
    exportReadyNotice:
      options.exportReadyNotice ??
      ((userId, exportId) => sendExportReadyNotice({ db, clock }, userId, { exportId })),
    analyticsEraser:
      options.analyticsEraser !== undefined
        ? options.analyticsEraser
        : createPostHogEraser(config.posthog),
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
  /** For the A-05 retry, which builds the export at once. */
  exportStore: ExportStore | null;
  exportReadyNotice: JobDeps['exportReadyNotice'];
}

export function buildAdminDeps(options: {
  config: Pick<AdminConfig, 'keys' | 'exportsBucket'>;
  db: Db;
  logger: Logger;
  clock?: Clock;
}): AdminBaseDeps {
  const { keys, exportsBucket } = options.config;
  const { db } = options;
  const clock = options.clock ?? systemClock;
  return {
    db,
    clock,
    logger: options.logger,
    phoneCipher: phoneCipherFor(keys),
    phoneHash: createPhoneHasher(keys.phoneHmac),
    exportStore: exportStoreFor(exportsBucket),
    exportReadyNotice: (userId, exportId) =>
      sendExportReadyNotice({ db, clock }, userId, { exportId }),
  };
}
