import { CATEGORY_IDS } from '@paisaroll/engine';

/**
 * Default buckets for categories the contract has and the engine doesn't yet. Delete this file when
 * WS1 adds them (docs/plans/STATUS.md WS1 follow-ups).
 *
 * eating_out → Lifestyle: owner, 2026-12-06 (conflict-log 61). Until the engine lists it, its
 * `bucketOf('eating_out')` throws; the api passes this default as a remap so the engine never looks
 * the category up in its own table.
 */
const PENDING_DEFAULTS = { eating_out: 'lifestyle' } as const;

/** The pending defaults the engine doesn't know yet (empty once WS1 lands them). */
export function pendingDefaultBuckets(): Partial<Record<string, 'lifestyle'>> {
  const known = CATEGORY_IDS as readonly string[];
  return Object.fromEntries(Object.entries(PENDING_DEFAULTS).filter(([c]) => !known.includes(c)));
}
