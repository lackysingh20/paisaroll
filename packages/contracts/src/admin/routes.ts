import { createRoute, z } from '@hono/zod-openapi';
import { errors, iapAuth, json, Timestamp, Uuid } from '../common';
import { ConsentType } from '../routes/account';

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
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

const page = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });

export const StaffMe = z.object({ email: z.email(), role: StaffRole }).openapi('StaffMe');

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

export const searchUsers = createRoute({
  method: 'get',
  path: '/admin/users/search',
  operationId: 'adminSearchUsers',
  tags: ['admin'],
  summary: 'Find a user by full phone number (results masked)',
  security: iapAuth,
  request: {
    query: z.object({ phone: z.string().regex(/^\+91[6-9]\d{9}$/) }),
  },
  responses: {
    200: {
      description: 'Matches (0 or 1).',
      content: json(z.object({ users: z.array(UserSummary) })),
    },
    ...errors(400, 401, 403),
  },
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
    }),
  ),
  otpLockedUntil: Timestamp.nullable(),
  coinBalance: z.number().int().openapi({ description: 'Coins. They have no cash value.' }),
  privacyRequests: z.array(
    z.object({
      id: Uuid,
      kind: z.enum(['export', 'delete']),
      status: z.string(),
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
    ...errors(401, 403, 404),
  },
});

export const ReasonRequest = z.object({ reason: Reason }).openapi('AdminReasonRequest');

export const RevealedContact = z
  .object({ phone: z.string(), email: z.email().nullable(), name: z.string().nullable() })
  .openapi('AdminRevealedContact');

export const revealUser = createRoute({
  method: 'post',
  path: '/admin/users/{id}/reveal',
  operationId: 'adminRevealUser',
  tags: ['admin'],
  summary: 'Show unmasked contact details (support or admin; reason logged)',
  security: iapAuth,
  request: { params: UserIdParam, body: { content: json(ReasonRequest), required: true } },
  responses: {
    200: { description: 'Contact details.', content: json(RevealedContact) },
    ...errors(400, 401, 403, 404),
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
    status: z.string(),
    requestedAt: Timestamp,
    dueBy: Timestamp,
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
      status: z.string().optional(),
    }),
  },
  responses: {
    200: { description: 'Requests, oldest due first.', content: json(page(PrivacyRequestItem)) },
    ...errors(400, 401, 403),
  },
});

export const CoinAdjustRequest = z
  .object({
    userId: Uuid,
    coins: z
      .number()
      .int()
      .refine((n) => n !== 0, 'Must not be zero')
      .openapi({ description: 'Positive grants, negative removes. Coins have no cash value.' }),
    reason: Reason,
  })
  .openapi('AdminCoinAdjustRequest');

export const adjustCoins = createRoute({
  method: 'post',
  path: '/admin/coins/adjust',
  operationId: 'adminAdjustCoins',
  tags: ['admin'],
  summary: 'Add or remove coins with a reason (admin only)',
  security: iapAuth,
  request: { body: { content: json(CoinAdjustRequest), required: true } },
  responses: {
    200: {
      description: 'New balance.',
      content: json(z.object({ ledgerEntryId: Uuid, coinBalance: z.number().int() })),
    },
    ...errors(400, 401, 403, 404),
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
  security: iapAuth,
  request: {
    params: z.object({ id: Uuid }),
    body: {
      content: json(z.object({ decision: z.enum(['approve', 'reject']), reason: Reason })),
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
    ...errors(401, 403),
  },
});

export const PublishConfigRequest = z
  .object({
    baseVersion: z
      .number()
      .int()
      .openapi({ description: 'Rejected with 409 if the live version moved on.' }),
    flags: z.record(z.string(), z.boolean()),
    values: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
    minSupportedAppVersion: z.object({ android: z.string(), ios: z.string() }),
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
    ...errors(400, 401, 403, 409),
  },
});

export const ContentItem = z
  .object({
    key: z.string().regex(/^[a-z0-9_.-]+$/),
    locale: z.enum(['en', 'hi']),
    kind: z.enum(['faq', 'insight', 'notification', 'legal']),
    body: z.string(),
    version: z.number().int(),
    updatedAt: Timestamp,
    updatedBy: z.email(),
  })
  .openapi('AdminContentItem');

export const listContent = createRoute({
  method: 'get',
  path: '/admin/content',
  operationId: 'adminListContent',
  tags: ['admin'],
  summary: 'FAQ, insight, notification and legal copy',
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
  summary: 'Save a new version of a content item (admin only)',
  security: iapAuth,
  request: {
    params: z.object({ key: ContentItem.shape.key }),
    body: {
      content: json(
        z.object({
          locale: ContentItem.shape.locale,
          kind: ContentItem.shape.kind,
          body: z.string().min(1).max(5000),
          baseVersion: z.number().int().nullable(),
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

export const listAudit = createRoute({
  method: 'get',
  path: '/admin/audit',
  operationId: 'adminListAudit',
  tags: ['admin'],
  summary: 'Audit log, newest first',
  security: iapAuth,
  request: {
    query: Paging.extend({ targetUserId: Uuid.optional(), actor: z.string().optional() }),
  },
  responses: {
    200: { description: 'Entries.', content: json(page(AuditEntry)) },
    ...errors(400, 401, 403),
  },
});
