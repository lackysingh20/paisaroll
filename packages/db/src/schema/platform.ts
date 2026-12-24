import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  customType,
  date,
  index,
  inet,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * Platform tables: identity, sessions, consents, devices, OTP, rate limits, config, content,
 * staff, audit and entitlements (master plan §6 data model). Domain tables come in a later pass.
 *
 * Conventions:
 * - Column names are snake_case (drizzle `casing: 'snake_case'`).
 * - Times are timestamptz in UTC. Calendar days are computed in Asia/Kolkata by the app layer.
 * - Phone numbers are never stored in plain text: `phone_enc` (AES-GCM, key in Secret Manager)
 *   and `phone_hmac` (HMAC-SHA256 with a separate secret) for lookups.
 */

export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});

export const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const userStatus = pgEnum('user_status', ['active', 'deletion_scheduled', 'deleted']);

export const users = pgTable(
  'users',
  {
    id: uuid().primaryKey().defaultRandom(),
    phoneEnc: bytea().notNull(),
    phoneHmac: bytea().notNull(),
    name: text(),
    email: text(),
    referralCode: text().notNull(),
    referredBy: uuid().references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
    status: userStatus().notNull().default('active'),
    createdAt: createdAt(),
    updatedAt: createdAt(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    uniqueIndex('users_phone_hmac_key').on(t.phoneHmac),
    uniqueIndex('users_referral_code_key').on(t.referralCode),
  ],
);

export const consentType = pgEnum('consent_type', [
  'terms_privacy',
  'account_updates',
  'marketing',
  'statement_processing',
  'credit_bureau',
  'lender_sharing',
  // contracts pass 2 (consents.md §12 C1)
  'reminders',
  'analytics',
  'parser_improvement',
]);

export const consentStatus = pgEnum('consent_status', ['granted', 'withdrawn']);

export const contentLocale = pgEnum('content_locale', ['en', 'hi']);

export const consentSurface = pgEnum('consent_surface', ['app', 'web', 'admin']);

/**
 * Append-only consent ledger: one row per change (SH-BRD §4.2; DPDP). The latest row per type wins.
 * Rows outlive account erasure: the users row is pseudonymised, never deleted (retention.md §7.3),
 * so the foreign key restricts deletes instead of cascading (consents.md §12 C6).
 */
export const consents = pgTable(
  'consents',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    type: consentType().notNull(),
    status: consentStatus().notNull(),
    documentVersion: text().notNull(),
    /** Language the notice was shown in (consents.md §6). */
    locale: contentLocale().notNull().default('en'),
    /** `user`, `system` or `staff:<staff id>`. Staff record withdrawals only, never grants. */
    actor: text().notNull().default('user'),
    surface: consentSurface().notNull().default('app'),
    /** SHA-256 of the notice text shown, when known. */
    textSha256: bytea(),
    requestId: text(),
    installId: uuid(),
    appVersion: text(),
    ip: inet(),
    createdAt: createdAt(),
  },
  (t) => [index('consents_user_type_created_idx').on(t.userId, t.type, t.createdAt.desc())],
);

export const platform = pgEnum('platform', ['android', 'ios']);

export const attestationStatus = pgEnum('attestation_status', ['unverified', 'passed', 'failed']);

/** One row per app install a user has signed in on. One active device per user (SH-BRD §4.4). */
export const devices = pgTable(
  'devices',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    installId: uuid().notNull(),
    platform: platform().notNull(),
    model: text(),
    osVersion: text(),
    appVersion: text().notNull(),
    expoPushToken: text(),
    attestation: attestationStatus().notNull().default('unverified'),
    attestedAt: timestamp({ withTimezone: true }),
    /** App Attest key for later assertions (referral claims); iOS only. */
    appAttestKeyId: text(),
    appAttestPublicKey: bytea(),
    appAttestCounter: bigint({ mode: 'number' }),
    active: boolean().notNull().default(true),
    firstSeenAt: createdAt(),
    lastSeenAt: createdAt(),
  },
  (t) => [
    uniqueIndex('devices_user_install_key').on(t.userId, t.installId),
    uniqueIndex('devices_one_active_per_user_key')
      .on(t.userId)
      .where(sql`${t.active}`),
    index('devices_install_id_idx').on(t.installId),
  ],
);

/**
 * Refresh tokens, stored hashed. Each rotation adds a row in the same family and marks the old
 * one rotated. Presenting a rotated token revokes the whole family (RFC 9700 reuse detection).
 */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid().primaryKey().defaultRandom(),
    familyId: uuid().notNull(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    deviceId: uuid()
      .notNull()
      .references(() => devices.id, { onDelete: 'cascade' }),
    tokenHash: bytea().notNull(),
    createdAt: createdAt(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    /** When its access token was first used: proof that the phone received this pair. */
    confirmedAt: timestamp({ withTimezone: true }),
    rotatedAt: timestamp({ withTimezone: true }),
    revokedAt: timestamp({ withTimezone: true }),
    revokedReason: text(),
  },
  (t) => [
    uniqueIndex('sessions_token_hash_key').on(t.tokenHash),
    index('sessions_family_idx').on(t.familyId),
    index('sessions_user_idx').on(t.userId),
    // Deleting a device deletes its sessions: without this, each one scans the whole table.
    index('sessions_device_idx').on(t.deviceId),
  ],
);

export const otpPurpose = pgEnum('otp_purpose', ['login', 'export', 'delete', 'phone_change']);

export const otpChannel = pgEnum('otp_channel', ['sms', 'whatsapp']);

/** OTPs, stored hashed. Valid 5 minutes; limits per SH-BRD §4.2 are enforced in code. */
export const otpRequests = pgTable(
  'otp_requests',
  {
    id: uuid().primaryKey().defaultRandom(),
    phoneHmac: bytea().notNull(),
    purpose: otpPurpose().notNull(),
    channel: otpChannel().notNull(),
    codeHash: bytea().notNull(),
    attempts: smallint().notNull().default(0),
    installId: uuid(),
    ip: inet(),
    createdAt: createdAt(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    consumedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index('otp_requests_phone_created_idx').on(t.phoneHmac, t.createdAt.desc())],
);

/** A number locked after 3 wrong codes, for 15 minutes (SH-BRD §4.2). Staff can clear it. */
export const otpLockouts = pgTable('otp_lockouts', {
  phoneHmac: bytea().primaryKey(),
  lockedUntil: timestamp({ withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

/** Fixed-window counters for per-phone, per-IP and per-device limits (no cache at launch). */
export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text().notNull(),
    windowStart: timestamp({ withTimezone: true }).notNull(),
    count: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);

/** Remote config. Each publish is a new version; the highest version is live. */
export const appConfig = pgTable('app_config', {
  version: integer().primaryKey(),
  flags: jsonb().$type<Record<string, boolean>>().notNull(),
  values: jsonb().$type<Record<string, string | number | boolean>>().notNull(),
  minAndroidVersion: text().notNull(),
  minIosVersion: text().notNull(),
  publishedAt: createdAt(),
  publishedBy: text().notNull(),
  reason: text().notNull(),
});

export const contentKind = pgEnum('content_kind', [
  'faq',
  'insight',
  'notification',
  'legal',
  'template',
  'system_gate',
]);

export const contentStatus = pgEnum('content_status', ['draft', 'published', 'retired']);

/**
 * Versioned copy edited in admin: FAQ, insight and notification text, legal documents, reason and
 * next-step templates, system-gate copy. A save is a draft; publishing makes a version live and
 * retires the one it replaces (PRD §13.9).
 */
export const content = pgTable(
  'content',
  {
    key: text().notNull(),
    locale: contentLocale().notNull(),
    version: integer().notNull(),
    kind: contentKind().notNull(),
    body: text().notNull(),
    status: contentStatus().notNull().default('draft'),
    updatedAt: createdAt(),
    updatedBy: text().notNull(),
    publishedAt: timestamp({ withTimezone: true }),
    /** The publishing staff member's email. */
    publishedBy: text(),
    /** Legal texts only: the day counsel signed this version off. */
    legalSignoffOn: date({ mode: 'string' }),
  },
  (t) => [primaryKey({ columns: [t.key, t.locale, t.version] })],
);

export const staffRole = pgEnum('staff_role', ['viewer', 'support', 'admin']);

export const staffUsers = pgTable(
  'staff_users',
  {
    id: uuid().primaryKey().defaultRandom(),
    email: text().notNull(),
    /** Google account subject from IAP's signed header; set on first sign-in. Stable when an email changes. */
    sub: text(),
    role: staffRole().notNull(),
    active: boolean().notNull().default(true),
    /** When they were switched off; null while active. Deleted 3 years after (retention.md §3.1). */
    deactivatedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    createdBy: text().notNull(),
  },
  (t) => [
    uniqueIndex('staff_users_email_key').on(sql`lower(${t.email})`),
    uniqueIndex('staff_users_sub_key').on(t.sub),
  ],
);

export const actorType = pgEnum('actor_type', ['staff', 'system']);

/**
 * Staff and system actions, including every reveal of personal data. Never holds personal data
 * itself. `target_user_id` has no foreign key so entries outlive a deleted user.
 */
export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid().primaryKey().defaultRandom(),
    at: createdAt(),
    actorType: actorType().notNull(),
    actor: text().notNull(),
    action: text().notNull(),
    targetUserId: uuid(),
    reason: text(),
    details: jsonb().$type<Record<string, unknown>>(),
  },
  (t) => [
    index('audit_log_target_at_idx').on(t.targetUserId, t.at.desc()),
    index('audit_log_at_idx').on(t.at.desc()),
  ],
);

export const privacyRequestKind = pgEnum('privacy_request_kind', ['export', 'delete']);

export const privacyRequestStatus = pgEnum('privacy_request_status', [
  'queued',
  'processing',
  'ready',
  'expired',
  'scheduled',
  'cancelled',
  'completed',
]);

/** Data export (ready within 72 hours) and account deletion (runs after 30 days) requests. */
export const privacyRequests = pgTable(
  'privacy_requests',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid().notNull(),
    kind: privacyRequestKind().notNull(),
    status: privacyRequestStatus().notNull(),
    requestedAt: createdAt(),
    dueAt: timestamp({ withTimezone: true }).notNull(),
    completedAt: timestamp({ withTimezone: true }),
    downloadObject: text(),
    downloadExpiresAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index('privacy_requests_due_idx').on(t.status, t.dueAt),
    index('privacy_requests_user_idx').on(t.userId),
  ],
);

export const entitlementSource = pgEnum('entitlement_source', [
  'none',
  'app_store',
  'play_store',
  'promo',
]);

/** Plus entitlement per user, kept in step with RevenueCat (inert while Plus is off, C5). */
export const entitlements = pgTable('entitlements', {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  plusActive: boolean().notNull().default(false),
  source: entitlementSource().notNull().default('none'),
  expiresAt: timestamp({ withTimezone: true }),
  updatedAt: createdAt(),
});

/** Webhook events already handled, so retries are idempotent. */
export const webhookEvents = pgTable(
  'webhook_events',
  {
    provider: text().notNull(),
    eventId: text().notNull(),
    receivedAt: createdAt(),
    processedAt: timestamp({ withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.provider, t.eventId] })],
);
