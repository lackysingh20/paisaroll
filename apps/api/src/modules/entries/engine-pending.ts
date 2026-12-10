/**
 * WS1 follow-up stand-in: `entryDateStatus` (CL 63) isn't in `@paisaroll/engine` yet. This is the
 * minimal decided rule, kept here so the swap to the engine call is one import. PENDING the
 * orchestrator's answer to WS6 Q2 (shared notes, WS6-assumptions.md); replace when WS1 lands it.
 */
import { addDays, cycleOf, type LocalDate } from '@paisaroll/engine';

/** CL 63: a closed cycle takes entries for 7 days after its close (salary day + 6). */
export const LATE_ENTRY_DAYS = 7;

export type EntryDateStatus = 'ok' | 'in_future' | 'cycle_closed';

/**
 * offline-sync.md §9 table: the future is refused; the current cycle is open; the cycle that just
 * closed is open until 7 days after its close; anything older is closed. `today` is the IST day the
 * server received the event.
 */
export function entryDateStatus(x: {
  entryDate: LocalDate;
  today: LocalDate;
  salaryDay: number;
}): EntryDateStatus {
  if (x.entryDate > x.today) return 'in_future';
  const current = cycleOf(x.today, x.salaryDay);
  if (x.entryDate >= current.start) return 'ok';
  const previous = cycleOf(addDays(current.start, -1), x.salaryDay);
  const lateOpen = x.today <= addDays(current.start, LATE_ENTRY_DAYS - 1);
  return lateOpen && x.entryDate >= previous.start ? 'ok' : 'cycle_closed';
}
