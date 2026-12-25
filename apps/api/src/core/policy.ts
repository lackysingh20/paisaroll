import { DAY_MS, MINUTE_MS } from './clock';

/**
 * Sign-in and session limits. Values from SH-BRD §4.2 / §4.4 are settled. Values marked PROPOSED
 * are not in any business document: they await sign-off (docs/plans/status/WS-2.md, open
 * questions) and can change here without touching logic.
 */
export const OTP_POLICY = {
  /** SH-BRD §4.2: valid 5 minutes. */
  validityMs: 5 * MINUTE_MS,
  /** SH-BRD §4.2: resend link after a 30-second countdown; enforced on the server too. */
  resendAfterMs: 30 * 1000,
  /** SH-BRD §4.2: at most 3 sends per 10 minutes per number (sliding window). */
  sendsPerWindow: 3,
  sendWindowMs: 10 * MINUTE_MS,
  /** SH-BRD §4.2: at most 5 sends a day per number. PROPOSED: "a day" is the IST calendar day. */
  sendsPerIstDay: 5,
  /** SH-BRD §4.2: 3 wrong codes lock the number for 15 minutes. */
  wrongCodesToLock: 3,
  lockMs: 15 * MINUTE_MS,
  /**
   * PROPOSED: wrong codes count towards the lock if made in the last 15 minutes and after the
   * number's last correct code. A fresh code doesn't reset the count.
   */
  wrongCodeWindowMs: 15 * MINUTE_MS,
  /** Owner, 2026-12-06: WhatsApp is offered from the 3rd send in the window (after 2 sends). */
  whatsappAfterSends: 2,
} as const;

/** PROPOSED: per-device and per-IP limits on the auth routes (Cloud Armor adds coarse per-IP limits). */
export const AUTH_LIMITS = {
  otpSendPerDevice: { limit: 10, window: 'ist-day' },
  otpSendPerIp: { limit: 60, windowMs: 60 * MINUTE_MS },
  verifyPerDevice: { limit: 10, windowMs: 10 * MINUTE_MS },
  verifyPerIp: { limit: 100, windowMs: 10 * MINUTE_MS },
  refreshPerDevice: { limit: 20, windowMs: 10 * MINUTE_MS },
  // Generous: carrier NAT puts many users behind one IP, and every active app refreshes.
  refreshPerIp: { limit: 600, windowMs: 10 * MINUTE_MS },
} as const;

export const SESSION_POLICY = {
  /** SH-BRD §4.4: refresh token 30 days. Each rotation issues a fresh 30 days (sliding). */
  refreshTtlMs: 30 * DAY_MS,
  /**
   * PROPOSED (auth-sessions §6): a rotated refresh token presented again by the same install
   * within this window is a lost-response retry, not reuse.
   */
  refreshRetryWindowMs: 60 * 1000,
} as const;

/** PROPOSED: how long sign-in waits for a Play Integrity or App Attest check before moving on. */
export const ATTESTATION_POLICY = {
  budgetMs: 3000,
} as const;

/** PROPOSED: anonymous funnel counters (POST /metrics/funnel). */
export const METRICS_POLICY = {
  /** Per IP, keyed by a hash; the IP is never stored with a counter. */
  funnelPerIp: { limit: 300, windowMs: 10 * MINUTE_MS },
  /** Only today or yesterday in IST: a phone near midnight may send yesterday's step. */
  funnelDaysBack: 1,
} as const;

/**
 * PROPOSED (security.md §8): the web deletion page's code request answers after this long, whether or
 * not a message is being sent, so its timing can't say which numbers have an account. Longer than the
 * SMS provider usually takes; a slower one finishes after the answer.
 */
export const WEB_CODE_POLICY = { answerMs: 1000 } as const;

/**
 * Account deletion (retention.md §7.5). The 30-day wait is the owner's decision (conflict log 62);
 * erasure falling due at 00:00 IST on day 30 is PROPOSED (C3), so the hourly run ends inside 30 days.
 */
export const PRIVACY_POLICY = {
  deletionWaitDays: 30,
  /** PROPOSED (retention.md §7.3; dpdp.md L8): erased numbers and installs earn no referral reward. */
  fraudMarkerDays: 365,
  /**
   * Data export (retention.md §8): ready within 72 hours, downloadable for 7 days (PROPOSED). The
   * live config's `export.ready_hours` and `export.download_days` override these (prd-v1.md).
   */
  exportReadyHours: 72,
  exportDownloadDays: 7,
  /** PROPOSED: how long one download link works. A new link is made on every status read. */
  exportLinkSeconds: 15 * 60,
} as const;

/** PROPOSED: GET /config is public; phones and the CDN may reuse it for 5 minutes. */
export const CONFIG_POLICY = { cacheSeconds: 300 } as const;

/**
 * Cycle close (engine-spec §12.4). PROPOSED (WS1-34): `lifestyle_within_plan` also needs this many
 * expenses in the cycle, the money type's own minimum (SH §12.7), so a user who logs nothing isn't paid.
 */
export const CYCLE_CLOSE_POLICY = {
  lifestyleWithinPlanMinExpenses: 10,
  /** PROPOSED: how many ended cycles back the nightly run looks for one that was never closed. */
  catchUpCycles: 3,
} as const;

/** Insight selection (prd-v1.md §8.11; engine-spec §13.3, §19 G9). */
export const INSIGHT_POLICY = {
  /** PROPOSED (PRD §8.11 rule 3, config `insights.cooldown_days`): an insight rests 7 days on Home. */
  cooldownDays: 7,
  /** SH §12.6: a category "jumps" at 15% or more over its usual. */
  categoryJumpBps: 1500,
  /** PROPOSED (engine-spec §13.2, §20 D-14): "usual" needs 3 full earlier cycles. */
  usualCycles: 3,
} as const;

/**
 * PROPOSED (retention.md §3.1): how long expired security rows are kept before the hourly purge
 * deletes them. `longestRateWindowMs` is the longest rate-limit window in use (the IST day);
 * `enforceLimit` refuses a longer one, so the purge can never delete a live window.
 */
export const RETENTION_POLICY = {
  otpRequestsMs: 30 * DAY_MS,
  sessionsAfterEndMs: 30 * DAY_MS,
  otpLockoutsAfterEndMs: DAY_MS,
  rateLimitsAfterEndMs: DAY_MS,
  longestRateWindowMs: DAY_MS,
  /** Rows kept past their use (retention.md §3.1, all PROPOSED there). A year is 365 days. */
  inactiveDevicesMs: 90 * DAY_MS,
  webhookEventsMs: 90 * DAY_MS,
  exportRequestsMs: 365 * DAY_MS,
  deletionRequestsMs: 3 * 365 * DAY_MS,
  auditLogMs: 3 * 365 * DAY_MS,
  consentsAfterDeletionMs: 3 * 365 * DAY_MS,
  staffAfterLeavingMs: 3 * 365 * DAY_MS,
} as const;

/**
 * PROPOSED (docs silent): when a referral held for review (A-07) is expected to be decided, shown
 * with the held coins (GET /coins/pending). Today once that day has passed.
 */
export const REFERRAL_POLICY = { reviewDays: 7 } as const;

/** Owner, conflict log 107 H2: revealing a member's personal data, per staff member. */
export const ADMIN_LIMITS = { revealsPerStaffPerHour: 30 } as const;
