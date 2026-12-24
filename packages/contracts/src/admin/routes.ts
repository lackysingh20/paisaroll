import { createRoute, z } from '@hono/zod-openapi';
import {
  Cursor,
  EMAIL_MAX,
  errors,
  IdempotencyHeaders,
  iapAuth,
  IsoDate,
  json,
  MAX_DB_INT,
  Timestamp,
  Uuid,
} from '../common';
import { ConsentType } from '../routes/account';
import { CoinEntry } from '../routes/rewards';

/**
 * admin-api, served on admin.paisaroll.com behind Identity-Aware Proxy (master plan §3 I, D18).
 * Every route verifies IAP's signed header and the staff role. Every write and every reveal of
 * personal data is written to the audit log.
 */

export const StaffRole = z.enum(['viewer', 'support', 'admin']).openapi('StaffRole');

export const Reason = z
  .string()
  .min(10)
  .max(500)
  .openapi({ description: 'Why the action is needed. Stored in the audit log.' });

const Paging = z.object({
  cursor: Cursor.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

const page = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });

export const StaffMe = z
  .object({
    id: Uuid.openapi({ description: '`staff_users.id`: marks "you" and matches audit actors.' }),
    email: z.email(),
    role: StaffRole,
  })
  .openapi('StaffMe');

export const getStaffMe = createRoute({
  method: 'get',
  path: '/admin/me',
  operationId: 'adminGetMe',
  tags: ['admin'],
  summary: 'The signed-in staff member and their role',
  security: iapAuth,
  responses: {
    200: { description: 'Staff member.', content: json(StaffMe) },
    ...errors(401, 403),
  },
});

export const UserSummary = z
  .object({
    id: Uuid,
    phoneMasked: z.string(),
    nameInitials: z.string().nullable(),
    createdAt: Timestamp,
    status: z.enum(['active', 'deletion_scheduled', 'deleted']),
  })
  .openapi('AdminUserSummary');

const PhoneNumber = z.string().regex(/^\+91[6-9]\d{9}$/);

const SearchResult = z.object({ users: z.array(UserSummary) });

/** Deprecated: the number ends up in load-balancer and proxy logs. Removed once the SPA uses `findUser`. */
export const searchUsers = createRoute({
  method: 'get',
  path: '/admin/users/search',
  operationId: 'adminSearchUsers',
  tags: ['admin'],
  summary: 'Find a user by full phone number (deprecated: use POST)',
  deprecated: true,
  security: iapAuth,
  request: {
    query: z.object({ phone: PhoneNumber }),
  },
  responses: {
    200: { description: 'Matches (0 or 1).', content: json(SearchResult) },
    ...errors(400, 401, 403),
  },
});

export const FindUserRequest = z
  .strictObject({
    phone: z
      .string()
      .min(1)
      .max(32)
      .optional()
      .openapi({
        description:
          'A full Indian mobile number in any common form ("98765 43210", "+91 98765-43210", "098765 43210"). ' +
          'The server normalises it to E.164 (+91…); anything else is 400.',
      }),
    userId: Uuid.optional(),
    inviteCode: z
      .string()
      .min(1)
      .max(32)
      .optional()
      .openapi({ description: "The member's own invite code, any case." }),
  })
  .refine((b) => [b.phone, b.userId, b.inviteCode].filter((v) => v !== undefined).length === 1, {
    message: 'Give exactly one of phone, userId or inviteCode.',
  })
  .openapi('AdminFindUserRequest', {
    description:
      'Exactly one of `phone`, `userId` or `inviteCode`. Searches are not audited (WS-10 open question 5).',
  });

export const findUser = createRoute({
  method: 'post',
  path: '/admin/users/search',
  operationId: 'adminFindUser',
  tags: ['admin'],
  summary: 'Find a user by full phone number, user ID or invite code (results masked)',
  description:
    'The number travels in the body, so it never reaches request logs (WS-10 CC-1 F). Exact match only (PRD §13.2).',
  security: iapAuth,
  request: {
    body: { content: json(FindUserRequest), required: true },
  },
  responses: {
    200: { description: 'Matches (0 or 1).', content: json(SearchResult) },
    ...errors(400, 401, 403),
  },
});

export const PrivacyRequestStatus = z
  .enum(['queued', 'processing', 'ready', 'expired', 'scheduled', 'cancelled', 'completed'])
  .openapi('AdminPrivacyRequestStatus', {
    description:
      'Export: queued → processing → ready → expired. Deletion: scheduled → completed, or cancelled.',
  });

export const UserDetail = UserSummary.extend({
  emailMasked: z.string().nullable(),
  consents: z.array(
    z.object({ type: ConsentType, status: z.enum(['granted', 'withdrawn']), updatedAt: Timestamp }),
  ),
  devices: z.array(
    z.object({
      platform: z.enum(['android', 'ios']),
      appVersion: z.string(),
      lastSeenAt: Timestamp,
      active: z.boolean(),
      liveSessions: z.number().int().nonnegative().openapi({
        description:
          'Sessions on this device that a revoke would end: not revoked, not rotated, not expired.',
      }),
    }),
  ),
  otpLockedUntil: Timestamp.nullable(),
  coinBalance: z.number().int().openapi({ description: 'Coins. They have no cash value.' }),
  privacyRequests: z.array(
    z.object({
      id: Uuid,
      kind: z.enum(['export', 'delete']),
      status: PrivacyRequestStatus,
      requestedAt: Timestamp,
    }),
  ),
}).openapi('AdminUserDetail', {
  description: 'Support view. No money amounts, entries or assessment internals are shown here.',
});

const UserIdParam = z.object({ id: Uuid });

export const getUser = createRoute({
  method: 'get',
  path: '/admin/users/{id}',
  operationId: 'adminGetUser',
  tags: ['admin'],
  summary: 'Support view of one user (masked)',
  security: iapAuth,
  request: { params: UserIdParam },
  responses: {
    200: { description: 'The user.', content: json(UserDetail) },
    ...errors(400, 401, 403, 404),
  },
});

export const ReasonRequest = z.strictObject({ reason: Reason }).openapi('AdminReasonRequest');

export const RevealField = z.enum(['phone', 'email', 'name']).openapi('AdminRevealField');

export const RevealReasonCode = z
  .enum(['support_request', 'privacy_request', 'fraud_review', 'other'])
  .openapi('AdminRevealReasonCode');

export const RevealRequest = z
  .strictObject({
    reason: Reason,
    field: RevealField.optional().openapi({
      description:
        'Reveal only this field (data minimisation). Omitted: all three, for the SPA until it sends a field.',
    }),
    reasonCode: RevealReasonCode.optional(),
  })
  .openapi('AdminRevealRequest');

export const RevealedContact = z
  .object({
    phone: z.string().optional(),
    email: z.email().nullable().optional(),
    name: z.string().nullable().optional(),
  })
  .openapi('AdminRevealedContact', {
    description: 'Only the field asked for, or all three when no field was named.',
  });

export const revealUser = createRoute({
  method: 'post',
  path: '/admin/users/{id}/reveal',
  operationId: 'adminRevealUser',
  tags: ['admin'],
  summary: 'Show unmasked contact details (support or admin; reason logged)',
  description:
    'At most 30 reveals an hour per staff member (owner, conflict log 107 H2); past that, 429 rate_limited.',
  security: iapAuth,
  request: { params: UserIdParam, body: { content: json(RevealRequest), required: true } },
  responses: {
    200: { description: 'Contact details.', content: json(RevealedContact) },
    ...errors(400, 401, 403, 404, 429),
  },
});

export const revokeSessions = createRoute({
  method: 'post',
  path: '/admin/users/{id}/sessions/revoke',
  operationId: 'adminRevokeSessions',
  tags: ['admin'],
  summary: 'Sign the user out everywhere (support or admin)',
  security: iapAuth,
  request: { params: UserIdParam, body: { content: json(ReasonRequest), required: true } },
  responses: {
    204: { description: 'Revoked.' },
    ...errors(400, 401, 403, 404),
  },
});

export const unlockOtp = createRoute({
  method: 'post',
  path: '/admin/users/{id}/otp/unlock',
  operationId: 'adminUnlockOtp',
  tags: ['admin'],
  summary: 'Clear an OTP lockout (support or admin)',
  security: iapAuth,
  request: { params: UserIdParam, body: { content: json(ReasonRequest), required: true } },
  responses: {
    204: { description: 'Unlocked.' },
    ...errors(400, 401, 403, 404),
  },
});

export const PrivacyRequestItem = z
  .object({
    id: Uuid,
    userId: Uuid,
    kind: z.enum(['export', 'delete']),
    status: PrivacyRequestStatus,
    requestedAt: Timestamp,
    dueBy: Timestamp,
    completedAt: Timestamp.nullable(),
    downloadExpiresAt: Timestamp.nullable().openapi({ description: 'Exports only.' }),
  })
  .openapi('AdminPrivacyRequest');

export const listPrivacyRequests = createRoute({
  method: 'get',
  path: '/admin/privacy/requests',
  operationId: 'adminListPrivacyRequests',
  tags: ['admin'],
  summary: 'Export and deletion queue',
  security: iapAuth,
  request: {
    query: Paging.extend({
      kind: z.enum(['export', 'delete']).optional(),
      status: PrivacyRequestStatus.optional().openapi({
        description: 'Omit for open requests: queued, processing and scheduled (PROPOSED).',
      }),
    }),
  },
  responses: {
    200: { description: 'Requests, oldest due first.', content: json(page(PrivacyRequestItem)) },
    ...errors(400, 401, 403),
  },
});

export const CoinAdjustRequest = z
  .strictObject({
    userId: Uuid,
    coins: z
      .number()
      .int()
      .min(-MAX_DB_INT)
      .max(MAX_DB_INT)
      .refine((n) => n !== 0, 'Must not be zero')
      .openapi({ description: 'Positive grants, negative removes. Coins have no cash value.' }),
    reasonCode: z
      .enum(['goodwill', 'bug_fix', 'fraud_reversal', 'other'])
      .openapi({ description: 'PRD §13.6. Stored in the audit row with the reason.' }),
    reason: Reason,
  })
  .openapi('AdminCoinAdjustRequest');

export const adjustCoins = createRoute({
  method: 'post',
  path: '/admin/coins/adjust',
  operationId: 'adminAdjustCoins',
  tags: ['admin'],
  summary: 'Add or remove coins with a reason (admin only)',
  description:
    'Moves coins, so it is idempotent (security §8): a retry with the same key returns the first result; ' +
    'the key on another body gets 409 idempotency_key_reused.',
  security: iapAuth,
  request: {
    headers: IdempotencyHeaders,
    body: { content: json(CoinAdjustRequest), required: true },
  },
  responses: {
    200: {
      description: 'New balance.',
      content: json(z.object({ ledgerEntryId: Uuid, coinBalance: z.number().int() })),
    },
    ...errors(400, 401, 403, 404, 409),
  },
});

export const ReferralReviewItem = z
  .object({
    id: Uuid,
    referrerId: Uuid,
    friendId: Uuid,
    status: z.enum(['pending_review', 'approved', 'rejected', 'rewarded']),
    flags: z.array(
      z.enum([
        'repeat_device',
        'repeat_phone',
        'attestation_failed',
        'monthly_cap',
        'setup_incomplete',
      ]),
    ),
    referrerMonthCount: z.number().int().nonnegative().openapi({
      description: "Referrals the referrer has had rewarded this month (the monthly cap's signal).",
    }),
    createdAt: Timestamp,
  })
  .openapi('AdminReferralReviewItem');

export const listReferralReviews = createRoute({
  method: 'get',
  path: '/admin/referrals/review',
  operationId: 'adminListReferralReviews',
  tags: ['admin'],
  summary: 'Referrals held for fraud review',
  security: iapAuth,
  request: { query: Paging },
  responses: {
    200: { description: 'Referrals.', content: json(page(ReferralReviewItem)) },
    ...errors(400, 401, 403),
  },
});

export const decideReferral = createRoute({
  method: 'post',
  path: '/admin/referrals/{id}/decision',
  operationId: 'adminDecideReferral',
  tags: ['admin'],
  summary: 'Approve or reject a held referral (support or admin)',
  description: '409 referral_not_pending when the referral is no longer held for review.',
  security: iapAuth,
  request: {
    params: z.object({ id: Uuid }),
    body: {
      content: json(z.strictObject({ decision: z.enum(['approve', 'reject']), reason: Reason })),
      required: true,
    },
  },
  responses: {
    200: { description: 'The referral after the decision.', content: json(ReferralReviewItem) },
    ...errors(400, 401, 403, 404, 409),
  },
});

export const ConfigVersion = z
  .object({
    version: z.number().int(),
    flags: z.record(z.string(), z.boolean()),
    values: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
    minSupportedAppVersion: z.object({ android: z.string(), ios: z.string() }),
    publishedAt: Timestamp,
    publishedBy: z.string().openapi({
      description:
        "The publishing staff member's email, or `migration` for a version seeded by a migration.",
    }),
  })
  .openapi('AdminConfigVersion');

export const getAdminConfig = createRoute({
  method: 'get',
  path: '/admin/config',
  operationId: 'adminGetConfig',
  tags: ['admin'],
  summary: 'The live remote config',
  security: iapAuth,
  responses: {
    200: { description: 'Live config.', content: json(ConfigVersion) },
    ...errors(401, 403, 503),
  },
});

export const PublishConfigRequest = z
  .strictObject({
    baseVersion: z
      .number()
      .int()
      .max(MAX_DB_INT)
      .openapi({ description: 'Rejected with 409 if the live version moved on.' }),
    flags: z.record(z.string(), z.boolean()),
    // Each key's own range and pattern (ConfigKeySpec) is checked after these.
    values: z.record(
      z.string(),
      z.union([z.string().max(1000), z.number().max(Number.MAX_SAFE_INTEGER), z.boolean()]),
    ),
    minSupportedAppVersion: z.strictObject({
      android: z.string().max(50),
      ios: z.string().max(50),
    }),
    reason: Reason,
  })
  .openapi('AdminPublishConfigRequest');

export const publishConfig = createRoute({
  method: 'put',
  path: '/admin/config',
  operationId: 'adminPublishConfig',
  tags: ['admin'],
  summary: 'Publish a new config version (admin only)',
  security: iapAuth,
  request: { body: { content: json(PublishConfigRequest), required: true } },
  responses: {
    200: { description: 'The new live config.', content: json(ConfigVersion) },
    ...errors(400, 401, 403, 409, 503),
  },
});

export const ConfigVersionSummary = z
  .object({
    version: z.number().int(),
    publishedAt: Timestamp,
    publishedBy: ConfigVersion.shape.publishedBy,
    reason: z.string(),
  })
  .openapi('AdminConfigVersionSummary');

export const listConfigVersions = createRoute({
  method: 'get',
  path: '/admin/config/versions',
  operationId: 'adminListConfigVersions',
  tags: ['admin'],
  summary: 'Config change history, newest first',
  security: iapAuth,
  request: { query: Paging },
  responses: {
    200: { description: 'Versions.', content: json(page(ConfigVersionSummary)) },
    ...errors(400, 401, 403),
  },
});

export const ConfigKeySpec = z
  .object({
    key: z.string(),
    section: z.enum(['flags', 'values']),
    type: z.enum(['boolean', 'integer', 'string']),
    default: z.union([z.string(), z.number(), z.boolean()]),
    min: z.number().optional(),
    max: z.number().optional(),
    pattern: z
      .string()
      .optional()
      .openapi({ description: 'Regular expression a string must match.' }),
    locked: z.boolean().openapi({
      description:
        'Shown but not editable in A-08: it follows legal approval or forces every phone to resync.',
    }),
    unit: z.string().optional().openapi({ description: 'What a number counts, such as `days`.' }),
    editRole: StaffRole.nullable().openapi({
      description: 'The lowest role that may change it; null for a locked key.',
    }),
    description: z.string(),
  })
  .openapi('AdminConfigKeySpec');

/**
 * Every key the live config may hold. A new key joins this list in the same change that seeds it,
 * so A-08 can type-check edits and never adds or removes keys itself (WS-10 open question 10).
 */
export const CONFIG_KEY_SPECS: readonly z.infer<typeof ConfigKeySpec>[] = [
  {
    key: 'plusEnabled',
    section: 'flags',
    type: 'boolean',
    default: false,
    locked: false,
    editRole: 'admin',
    description: 'PaisaRoll Plus is switched on (master plan C5: off at launch).',
  },
  {
    key: 'partnerProductsEnabled',
    section: 'flags',
    type: 'boolean',
    default: false,
    locked: false,
    editRole: 'admin',
    description: 'Partner products are shown (Phase 2 only, master plan C6).',
  },
  ...(
    [
      'terms_privacy',
      'account_updates',
      'marketing',
      'reminders',
      'analytics',
      'parser_improvement',
      'statement_processing',
    ] as const
  ).map((type) => ({
    key: `consent.${type}.version`,
    section: 'values' as const,
    type: 'string' as const,
    default: '1.0',
    pattern: '^\\d+\\.\\d+$',
    locked: true,
    editRole: null,
    description: `Published notice version for ${type} (MAJOR.MINOR, consents.md §5). Changes only after legal approval.`,
  })),
  {
    key: 'sync_epoch',
    section: 'values',
    type: 'integer',
    default: 1,
    min: 1,
    locked: true,
    editRole: null,
    description: 'Raising it makes every phone resync from scratch (offline-sync.md §13).',
  },
];

export const getConfigSchema = createRoute({
  method: 'get',
  path: '/admin/config/schema',
  operationId: 'adminGetConfigSchema',
  tags: ['admin'],
  summary: "Each config key's type, default, range and lock",
  description: 'Serves `CONFIG_KEY_SPECS` from the contracts package.',
  security: iapAuth,
  responses: {
    200: { description: 'Key specs.', content: json(z.object({ keys: z.array(ConfigKeySpec) })) },
    ...errors(401, 403),
  },
});

export const ConfigKeyChange = z
  .object({
    version: z.number().int().openapi({ description: 'The config version the change made.' }),
    at: Timestamp,
    by: z.string().openapi({ description: "The publishing staff member's email." }),
    from: ConfigKeySpec.shape.default,
    to: ConfigKeySpec.shape.default,
    reason: z.string().nullable(),
  })
  .openapi('AdminConfigKeyChange', {
    description: 'One change to one key, from its `config.key.change` audit row.',
  });

export const listConfigKeyHistory = createRoute({
  method: 'get',
  path: '/admin/config/keys/{key}/history',
  operationId: 'adminListConfigKeyHistory',
  tags: ['admin'],
  summary: "One config key's change history, newest first",
  description: 'From the audit log: who, when, old → new. 404 for a key not in `CONFIG_KEY_SPECS`.',
  security: iapAuth,
  request: {
    params: z.object({
      key: z
        .string()
        .regex(/^[A-Za-z0-9_.]+$/)
        .max(100),
    }),
    query: Paging,
  },
  responses: {
    200: { description: 'Changes.', content: json(page(ConfigKeyChange)) },
    ...errors(400, 401, 403, 404),
  },
});

export const ContentItem = z
  .object({
    key: z
      .string()
      .regex(/^[a-z0-9_.-]+$/)
      .max(100),
    locale: z.enum(['en', 'hi']),
    kind: z.enum(['faq', 'insight', 'notification', 'legal', 'template', 'system_gate']).openapi({
      description:
        '`template`: reason and next-step templates; `system_gate`: system-gate copy (PRD §13.9).',
    }),
    body: z.string(),
    version: z.number().int(),
    status: z.enum(['draft', 'published', 'retired']).openapi({
      description:
        'A save is a draft; publishing makes it live and retires the version it replaces.',
    }),
    updatedAt: Timestamp,
    updatedBy: z.email(),
    publishedAt: Timestamp.nullable(),
    publishedBy: z.string().nullable(),
    legalSignoffOn: IsoDate.nullable().openapi({
      description: 'Legal only: the day counsel signed this text off.',
    }),
  })
  .openapi('AdminContentItem');

export const listContent = createRoute({
  method: 'get',
  path: '/admin/content',
  operationId: 'adminListContent',
  tags: ['admin'],
  summary: 'FAQ, insight, notification, legal, template and system-gate copy',
  security: iapAuth,
  request: { query: Paging.extend({ kind: ContentItem.shape.kind.optional() }) },
  responses: {
    200: { description: 'Content.', content: json(page(ContentItem)) },
    ...errors(400, 401, 403),
  },
});

export const putContent = createRoute({
  method: 'put',
  path: '/admin/content/{key}',
  operationId: 'adminPutContent',
  tags: ['admin'],
  summary: 'Save a draft version of a content item (support or admin)',
  description:
    'Saves the next version as a draft against the version opened (`null` for a new item); 409 version_conflict ' +
    'if another save came first. Nothing goes live until it is published.',
  security: iapAuth,
  request: {
    params: z.object({ key: ContentItem.shape.key }),
    body: {
      content: json(
        z.strictObject({
          locale: ContentItem.shape.locale,
          kind: ContentItem.shape.kind,
          body: z.string().min(1).max(5000),
          baseVersion: z.number().int().max(MAX_DB_INT).nullable(),
        }),
      ),
      required: true,
    },
  },
  responses: {
    200: { description: 'Saved.', content: json(ContentItem) },
    ...errors(400, 401, 403, 409),
  },
});

const ContentKeyParam = z.object({ key: ContentItem.shape.key });

export const publishContent = createRoute({
  method: 'post',
  path: '/admin/content/{key}/publish',
  operationId: 'adminPublishContent',
  tags: ['admin'],
  summary: 'Publish a draft version (admin only)',
  description:
    'Makes the version live and retires the one it replaces. 409 version_conflict if it is not the latest draft. ' +
    '`legal` items need `legalSignoffOn` (400 without it). Consent notices are never published here (consents §5).',
  security: iapAuth,
  request: {
    params: ContentKeyParam,
    body: {
      content: json(
        z.strictObject({
          locale: ContentItem.shape.locale,
          version: z.number().int().positive().max(MAX_DB_INT),
          legalSignoffOn: IsoDate.optional(),
          reason: Reason,
        }),
      ),
      required: true,
    },
  },
  responses: {
    200: { description: 'The published version.', content: json(ContentItem) },
    ...errors(400, 401, 403, 404, 409),
  },
});

export const rollbackContent = createRoute({
  method: 'post',
  path: '/admin/content/{key}/rollback',
  operationId: 'adminRollbackContent',
  tags: ['admin'],
  summary: 'Republish an older version as a new version (admin only)',
  security: iapAuth,
  request: {
    params: ContentKeyParam,
    body: {
      content: json(
        z.strictObject({
          locale: ContentItem.shape.locale,
          toVersion: z.number().int().positive().max(MAX_DB_INT),
          reason: Reason,
        }),
      ),
      required: true,
    },
  },
  responses: {
    200: { description: 'The new live version.', content: json(ContentItem) },
    ...errors(400, 401, 403, 404, 409),
  },
});

export const listContentVersions = createRoute({
  method: 'get',
  path: '/admin/content/{key}/versions',
  operationId: 'adminListContentVersions',
  tags: ['admin'],
  summary: 'Every version of one content item in one language, newest first',
  security: iapAuth,
  request: {
    params: ContentKeyParam,
    query: Paging.extend({ locale: ContentItem.shape.locale }),
  },
  responses: {
    200: { description: 'Versions.', content: json(page(ContentItem)) },
    ...errors(400, 401, 403, 404),
  },
});

export const AuditEntry = z
  .object({
    id: Uuid,
    at: Timestamp,
    actorType: z.enum(['staff', 'system']),
    actor: z.string(),
    action: z.string(),
    targetUserId: Uuid.nullable(),
    reason: z.string().nullable(),
  })
  .openapi('AdminAuditEntry');

const AuditFilters = z.object({
  targetUserId: Uuid.optional(),
  actor: z.string().max(EMAIL_MAX).optional(),
  action: z
    .string()
    .max(100)
    .optional()
    .openapi({ description: 'Exact action, such as `user.reveal`.' }),
  from: Timestamp.optional().openapi({ description: 'Inclusive.' }),
  to: Timestamp.optional().openapi({ description: 'Exclusive.' }),
});

export const listAudit = createRoute({
  method: 'get',
  path: '/admin/audit',
  operationId: 'adminListAudit',
  tags: ['admin'],
  summary: 'Audit log, newest first',
  security: iapAuth,
  request: { query: Paging.extend(AuditFilters.shape) },
  responses: {
    200: { description: 'Entries.', content: json(page(AuditEntry)) },
    ...errors(400, 401, 403),
  },
});

export const exportAudit = createRoute({
  method: 'get',
  path: '/admin/audit/export',
  operationId: 'adminExportAudit',
  tags: ['admin'],
  summary: 'The filtered audit log as CSV (admin only; PROPOSED)',
  description:
    'Same filters as the list, newest first, at most 10,000 rows. The export writes its own audit row (`audit.export`).',
  security: iapAuth,
  request: { query: AuditFilters },
  responses: {
    200: { description: 'CSV, one header row.', content: { 'text/csv': { schema: z.string() } } },
    ...errors(400, 401, 403),
  },
});

// ---- A-11 staff and roles (PRD §13.11; WS-10 CC-1 A) ----
// The IAP allow-list itself stays in Terraform (WS4): these routes manage `staff_users` only.

export const StaffUser = z
  .object({
    id: Uuid,
    email: z.email(),
    role: StaffRole,
    active: z.boolean(),
    signedIn: z
      .boolean()
      .openapi({ description: 'Has signed in at least once (their Google account is bound).' }),
    createdAt: Timestamp,
    createdBy: z.string(),
  })
  .openapi('AdminStaffUser');

export const listStaff = createRoute({
  method: 'get',
  path: '/admin/staff',
  operationId: 'adminListStaff',
  tags: ['admin'],
  summary: 'Staff members and their roles (admin only)',
  security: iapAuth,
  responses: {
    200: { description: 'Staff.', content: json(z.object({ items: z.array(StaffUser) })) },
    ...errors(401, 403),
  },
});

export const createStaff = createRoute({
  method: 'post',
  path: '/admin/staff',
  operationId: 'adminCreateStaff',
  tags: ['admin'],
  summary: 'Add a staff member (admin only)',
  description: '409 staff_exists when the email is already listed, ignoring case.',
  security: iapAuth,
  request: {
    body: {
      content: json(
        z.strictObject({ email: z.email().max(EMAIL_MAX), role: StaffRole, reason: Reason }),
      ),
      required: true,
    },
  },
  responses: {
    201: { description: 'Added.', content: json(StaffUser) },
    ...errors(400, 401, 403, 409),
  },
});

export const updateStaff = createRoute({
  method: 'patch',
  path: '/admin/staff/{id}',
  operationId: 'adminUpdateStaff',
  tags: ['admin'],
  summary: "Change a staff member's role or switch them off (admin only)",
  description:
    '409 last_admin when it would leave no active admin. Staff cannot change their own row (403 forbidden).',
  security: iapAuth,
  request: {
    params: z.object({ id: Uuid }),
    body: {
      content: json(
        z.strictObject({
          role: StaffRole.optional(),
          active: z.boolean().optional(),
          reason: Reason,
        }),
      ),
      required: true,
    },
  },
  responses: {
    200: { description: 'The staff member.', content: json(StaffUser) },
    ...errors(400, 401, 403, 404, 409),
  },
});

// ---- A-05 privacy queue actions (PRD §13.5; consents §6, §8; WS-10 CC-1 B) ----

const PrivacyRequestIdParam = z.object({ id: Uuid });

export const retryPrivacyRequest = createRoute({
  method: 'post',
  path: '/admin/privacy/requests/{id}/retry',
  operationId: 'adminRetryPrivacyRequest',
  tags: ['admin'],
  summary: 'Re-queue an overdue export (support or admin)',
  description:
    'An export past `dueBy` while still queued or processing is queued again; `dueBy` does not change (conflict log 88). ' +
    'The build starts at once, without the answer waiting for it (conflict log 91). ' +
    'Anything else gets 409 privacy_request_not_retryable. Repeating the same retry while the export is still queued returns the same answer.',
  security: iapAuth,
  request: {
    params: PrivacyRequestIdParam,
    body: { content: json(ReasonRequest), required: true },
  },
  responses: {
    200: { description: 'The request.', content: json(PrivacyRequestItem) },
    ...errors(400, 401, 403, 404, 409),
  },
});

export const PrivacyNote = z
  .object({
    id: Uuid,
    at: Timestamp,
    actor: z.string().openapi({ description: '`staff:<id>`.' }),
    note: z.string(),
  })
  .openapi('AdminPrivacyNote', {
    description:
      'PROPOSED (WS-10 open question 7): stored as `privacy_request.note` audit rows. Staff must not type personal data.',
  });

export const listPrivacyNotes = createRoute({
  method: 'get',
  path: '/admin/privacy/requests/{id}/notes',
  operationId: 'adminListPrivacyNotes',
  tags: ['admin'],
  summary: 'Notes on a privacy request, oldest first (support or admin)',
  security: iapAuth,
  request: { params: PrivacyRequestIdParam },
  responses: {
    200: { description: 'Notes.', content: json(z.object({ items: z.array(PrivacyNote) })) },
    ...errors(400, 401, 403, 404),
  },
});

export const addPrivacyNote = createRoute({
  method: 'post',
  path: '/admin/privacy/requests/{id}/notes',
  operationId: 'adminAddPrivacyNote',
  tags: ['admin'],
  summary: 'Add a note to a privacy request (support or admin)',
  security: iapAuth,
  request: {
    params: PrivacyRequestIdParam,
    body: { content: json(z.strictObject({ note: z.string().min(1).max(1000) })), required: true },
  },
  responses: {
    201: { description: 'Added.', content: json(PrivacyNote) },
    ...errors(400, 401, 403, 404),
  },
});

export const withdrawConsent = createRoute({
  method: 'post',
  path: '/admin/users/{id}/consents/{type}/withdraw',
  operationId: 'adminWithdrawConsent',
  tags: ['admin'],
  summary: "Record a user's withdrawal made through support (support or admin)",
  description:
    'Writes a `withdrawn` consent row with surface `admin` and actor `staff:<id>`, plus one audit row. Staff never ' +
    'grant consent, so there is no grant route (consents §8). `terms_privacy` and `account_updates` get 409 ' +
    'consent_not_changeable: those end only with account deletion.',
  security: iapAuth,
  request: {
    params: z.object({ id: Uuid, type: ConsentType }),
    body: {
      content: json(
        z.strictObject({
          reason: Reason,
          ticketRef: z
            .string()
            .min(1)
            .max(64)
            .openapi({ description: 'The support ticket or chat the request came from.' }),
        }),
      ),
      required: true,
    },
  },
  responses: {
    204: { description: 'Withdrawn.' },
    ...errors(400, 401, 403, 404, 409, 503),
  },
});

// ---- A-02 tabs (PRD §13.3, screens §11; WS-10 CC-1 C). No amounts, notes or message bodies. ----

export const UserTracker = z
  .object({
    cycleStart: IsoDate.nullable().openapi({ description: 'Null before tracker setup.' }),
    cycleEnd: IsoDate.nullable(),
    lastSyncAt: Timestamp.nullable().openapi({
      description: 'When the phone last sent an entry change (sync events are kept 90 days).',
    }),
    entryCounts: z.object({
      total: z.number().int().nonnegative().openapi({ description: 'Entries not deleted.' }),
      last30Days: z
        .number()
        .int()
        .nonnegative()
        .openapi({ description: 'Entries not deleted, dated in the last 30 IST days.' }),
    }),
    balanceUpdatedAt: Timestamp.nullable().openapi({
      description: 'When the member last entered their balance. Null before tracker setup.',
    }),
    balanceOutdated: z.enum(['salary_not_credited', 'stale']).nullable().openapi({
      description: 'Why the balance shows as outdated in the app today, or null when it is fresh.',
    }),
    streak: z.object({
      current: z.number().int().nonnegative(),
      best: z.number().int().nonnegative(),
    }),
    lastEntryOn: IsoDate.nullable().openapi({ description: 'The latest entry date, not deleted.' }),
  })
  .openapi('AdminUserTracker', { description: 'No amounts, notes or categories.' });

export const getUserTracker = createRoute({
  method: 'get',
  path: '/admin/users/{id}/tracker',
  operationId: 'adminGetUserTracker',
  tags: ['admin'],
  summary: "The user's tracker state, without amounts",
  security: iapAuth,
  request: { params: UserIdParam },
  responses: {
    200: { description: 'Tracker.', content: json(UserTracker) },
    ...errors(400, 401, 403, 404),
  },
});

export const UserCoinEntry = CoinEntry.extend({
  actor: z.string().openapi({ description: '`system` or `staff:<id>`.' }),
  createdAt: Timestamp,
}).openapi('AdminUserCoinEntry');

export const listUserCoins = createRoute({
  method: 'get',
  path: '/admin/users/{id}/coins',
  operationId: 'adminListUserCoins',
  tags: ['admin'],
  summary: "The user's coin ledger, newest first",
  security: iapAuth,
  request: { params: UserIdParam, query: Paging },
  responses: {
    200: { description: 'Ledger entries.', content: json(page(UserCoinEntry)) },
    ...errors(400, 401, 403, 404),
  },
});

export const UserReferral = z
  .object({
    id: Uuid,
    side: z.enum(['referrer', 'friend']),
    status: z.enum([
      'joined',
      'finishing_setup',
      'pending_review',
      'approved',
      'rewarded',
      'not_eligible',
      'rejected',
    ]),
    flags: ReferralReviewItem.shape.flags,
    createdAt: Timestamp,
  })
  .openapi('AdminUserReferral');

export const listUserReferrals = createRoute({
  method: 'get',
  path: '/admin/users/{id}/referrals',
  operationId: 'adminListUserReferrals',
  tags: ['admin'],
  summary: "The user's referrals, as referrer and as friend",
  security: iapAuth,
  request: { params: UserIdParam },
  responses: {
    200: { description: 'Referrals.', content: json(z.object({ items: z.array(UserReferral) })) },
    ...errors(400, 401, 403, 404),
  },
});

export const UserNotification = z
  .object({
    id: Uuid,
    kind: z.string().openapi({ description: 'Catalogue id, N01–N20 (notifications.md).' }),
    channel: z.enum(['push', 'sms', 'whatsapp']),
    status: z.enum(['scheduled', 'sent', 'skipped', 'failed']),
    createdAt: Timestamp,
    scheduledFor: Timestamp.openapi({ description: 'When it was planned to go.' }),
    sentAt: Timestamp.nullable(),
    skipReason: z.string().nullable().openapi({
      description:
        'Why a skipped or failed one did not go: a code such as `quiet_hours`, never text.',
    }),
  })
  .openapi('AdminUserNotification');

export const listUserNotifications = createRoute({
  method: 'get',
  path: '/admin/users/{id}/notifications',
  operationId: 'adminListUserNotifications',
  tags: ['admin'],
  summary: 'Notifications planned or sent to the user, newest first (no message text)',
  security: iapAuth,
  request: { params: UserIdParam, query: Paging },
  responses: {
    200: { description: 'Notifications.', content: json(page(UserNotification)) },
    ...errors(400, 401, 403, 404),
  },
});
