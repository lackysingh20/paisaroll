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

export const USER_REFERRAL_STATUS_LABEL: Record<Schemas['AdminUserReferral']['status'], string> = {
  joined: 'Joined',
  finishing_setup: 'Finishing setup',
  pending_review: 'Waiting for review',
  approved: 'Approved',
  rewarded: 'Rewarded',
  not_eligible: 'Not eligible',
  rejected: 'Rejected',
};

/** Coin ledger reasons in words (PRD §9.3); a reason not listed shows as stored. */
export const COIN_REASON_LABEL: Record<string, string> = {
  tracker_setup: 'Tracker set up',
  first_goal: 'First goal',
  goal_milestone: 'Goal milestone',
  goal_achieved: 'Goal achieved',
  streak_week: 'Streak week',
  no_spend_day: 'No-spend day',
  lifestyle_within_plan: 'Lifestyle within plan',
  balance_fresh: 'Balance kept fresh',
  weekly_checkin: 'Weekly check-in',
  referral: 'Referral',
  support_adjustment: 'Support adjustment',
  streak_freeze: 'Streak freeze',
  wrap_theme: 'Wrap theme',
  expiry: 'Expired',
  reversal: 'Reversed',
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
  'privacy_request.retry': 'Retried a data export',
  'consent.withdraw': 'Recorded a consent withdrawal',
  'content.publish': 'Published content',
  'content.rollback': 'Rolled back content',
  'audit.export': 'Exported the audit log',
};

/**
 * The other actions in the log, from staff, the api and its jobs. They have no agreed words yet, so
 * A-10 lists them and filters by them as stored.
 */
export const UNNAMED_ACTIONS = [
  'analytics.erased',
  'coins.adjust',
  'config.key.change',
  'config.publish',
  'content.save',
  'phone.rekeyed',
  'privacy.deletion_cancelled',
  'privacy.deletion_completed',
  'privacy.deletion_requested',
  'privacy.export_ready',
  'privacy.export_requested',
  'session.refresh_reused',
  'staff.bootstrap',
] as const;
