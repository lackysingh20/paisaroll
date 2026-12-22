import { MINUTE_MS } from '../../core/clock';

/** SH §11.3: the emergency fund plus up to 5 custom goals at a time (free while Plus is off). */
export const MAX_CUSTOM_GOALS = 5;

/**
 * PROPOSED (PRD §7.6 rule 1; WS-6 brief "Ask, don't guess"): the emergency fund's target is the next
 * of these multiples of the monthly salary (PR-ID §3). On reaching a step before the last, the target
 * steps up and the goal stays active; only the last step completes it. Milestones count once per
 * goal, so after a step-up the 25/50/75% already reached earn nothing again.
 */
export const EMERGENCY_STEPS = [1, 3, 6] as const;

/** PRD §7.6 rule 9 and §9.7: the ₹10K Saver badge at ₹10,000 of net deposits across all goals. */
export const SAVER_BADGE_PAISE = 10_000_00;

/**
 * Conflict log 95 (owner, 2026-12-22): a deposit that reaches the server more than 5 minutes after
 * its recorded time is a background one (N15, N20); any other is celebrated in the app (G9).
 */
export const BACKGROUND_DEPOSIT_MS = 5 * MINUTE_MS;
