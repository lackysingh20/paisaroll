import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../core/clock';

/**
 * Sync limits and clock rules (offline-sync.md). Every value is PROPOSED there and awaits sign-off;
 * they live here, not in core/policy.ts (WS2's), so they can change without touching logic.
 */
export const SYNC_POLICY = {
  /** §6: at most 100 events (the contract also caps it) and 256 KB per push. */
  maxEventsPerPush: 100,
  maxPushBytes: 256 * 1024,
  /** §6: 60 pushes a minute per user. */
  pushesPerMinute: 60,
  /** §7: pull page size. */
  pullDefaultLimit: 500,
  pullMaxLimit: 1000,
  /** §7: tombstones and processed event ids are kept at least 90 days; older cursors get 410. */
  tombstoneHorizonMs: 90 * DAY_MS,
  /** §9: the corrected save time is clamped to the last 35 days and never after the receive time. */
  correctionWindowMs: 35 * DAY_MS,
  /** §9: beyond this skew, or this delay, the logged day is the day the server received it. */
  maxTrustedSkewMs: 10 * MINUTE_MS,
  maxTrustedDelayMs: 48 * HOUR_MS,
} as const;

/**
 * Entry types and their PROPOSED rules (categories.md §8). Each flag is a business sign-off item
 * (docs/plans/status/WS-6.md, Open questions).
 */
export const ENTRY_POLICY = {
  /** §8.3: a refund reduces its category's actual spend this cycle, floored at ₹0 per category. */
  refundsReduceSpend: true,
  /** §8.4: investment entries are accepted from the phone and count as actual investing. */
  investmentEntries: true,
} as const;
