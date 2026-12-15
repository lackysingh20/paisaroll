import type { Schemas } from '../api/client';

/** Plain words for contract enums, shared by every screen. */

export const STATUS_LABEL: Record<Schemas['AdminUserSummary']['status'], string> = {
  active: 'Active',
  deletion_scheduled: 'Deletion scheduled',
  deleted: 'Deleted',
};

export const CONSENT_LABEL: Record<Schemas['ConsentType'], string> = {
  terms_privacy: 'Terms and privacy policy',
  account_updates: 'Account updates',
  marketing: 'Marketing',
  reminders: 'Reminders',
  analytics: 'Analytics',
  parser_improvement: 'Statement parser improvement',
  statement_processing: 'Statement processing',
  credit_bureau: 'Credit bureau (Phase 2)',
  lender_sharing: 'Lender sharing (Phase 2)',
};

export const PRIVACY_KIND_LABEL = { export: 'Data export', delete: 'Account deletion' } as const;

/** The DB's privacy request statuses; the contract types them as plain strings (CC-1 B). */
export const PRIVACY_STATUS_LABEL: Record<string, string> = {
  queued: 'Queued',
  processing: 'Processing',
  ready: 'Ready',
  expired: 'Expired',
  scheduled: 'Scheduled',
  cancelled: 'Cancelled',
  completed: 'Completed',
};

export const REFERRAL_FLAG_LABEL: Record<
  Schemas['AdminReferralReviewItem']['flags'][number],
  string
> = {
  repeat_device: 'Device seen before',
  repeat_phone: 'Number seen before',
  attestation_failed: 'Device check failed',
  monthly_cap: 'Monthly limit reached',
  setup_incomplete: 'Setup not finished',
};

export const REFERRAL_STATUS_LABEL: Record<Schemas['AdminReferralReviewItem']['status'], string> = {
  pending_review: 'Waiting for review',
  approved: 'Approved',
  rejected: 'Rejected',
  rewarded: 'Rewarded',
};

/** Audit actions admin-api writes today (apps/api/src/admin/audit.ts); others show as stored. */
export const AUDIT_ACTION_LABEL: Record<string, string> = {
  'staff.bind': 'First sign-in',
  'user.reveal': 'Revealed contact details',
  'user.sessions.revoke': 'Signed out everywhere',
  'user.otp.unlock': 'Unlocked OTP',
  'referral.decide': 'Decided a referral',
  'staff.create': 'Added a staff member',
  'staff.update': 'Changed a staff member',
  'privacy_request.note': 'Added a privacy request note',
  'consent.withdraw': 'Recorded a consent withdrawal',
};
