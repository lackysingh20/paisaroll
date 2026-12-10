/**
 * TEMPORARY SHIM. Delete this file when WS1 ships these functions in `@paisaroll/engine` (WS1
 * follow-ups; owner ruling 2026-12-10 on WS6 Q2). It holds only behaviour that is already decided,
 * and nothing else goes in it:
 * - `eating_out` counts as Lifestyle (CL 61). The engine's `bucketOf('eating_out')` throws until
 *   then, so the api passes this default as a remap and the engine never looks it up itself.
 * - `entryDateStatus` per engine-spec §11.7 (CL 63), with the spec's signature and results.
 *
 * The `it.fails` tests in test/unit/engine-follow-ups.test.ts turn red when WS1's versions land:
 * then make them normal tests and delete the matching code here in the same commit.
 */
import { addDays, CATEGORY_IDS, cycleOf, type LocalDate } from '@paisaroll/engine';

/** CL 61: the contract's eleventh category and its default bucket. */
const PENDING_DEFAULTS = { eating_out: 'lifestyle' } as const;

/** The pending defaults the engine doesn't know yet (empty once WS1 lands them). */
export function pendingDefaultBuckets(): Partial<Record<string, 'lifestyle'>> {
  const known = CATEGORY_IDS as readonly string[];
  return Object.fromEntries(Object.entries(PENDING_DEFAULTS).filter(([c]) => !known.includes(c)));
}

/** CL 63: the last accepted day is salary day + 6 (engine-spec §11.7 rule 2, §19 G26). */
const LATE_ENTRY_DAYS = 7;

export type EntryDateStatus = 'current' | 'late_closed' | 'cycle_closed' | 'entry_date_in_future';

/** engine-spec §11.7 rule 1. `receivedOn` is the IST date the entry reaches the server. */
export function entryDateStatus(
  entryDate: LocalDate,
  receivedOn: LocalDate,
  salaryDay: number,
): EntryDateStatus {
  if (entryDate > receivedOn) return 'entry_date_in_future';
  const current = cycleOf(receivedOn, salaryDay);
  if (entryDate >= current.start) return 'current';
  const justClosed = cycleOf(addDays(current.start, -1), salaryDay);
  const lateOpen = receivedOn <= addDays(current.start, LATE_ENTRY_DAYS - 1);
  return lateOpen && entryDate >= justClosed.start ? 'late_closed' : 'cycle_closed';
}
