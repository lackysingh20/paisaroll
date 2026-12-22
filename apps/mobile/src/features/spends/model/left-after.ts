/** "Left until salary after this" for one spend (PRD §6.9; interaction-pass EN1), integer paise. */
import type { LocalDate } from '@paisaroll/engine';

import type { LocalEntry } from '@/core/outbox';

import { localSummary, type TrackerSummary } from './summary';

/**
 * What would be left with this spend saved; null when there is nothing to show: below zero, an
 * outdated balance, or (PROPOSED) a changed spend whose counted amount the phone doesn't know.
 */
export function leftAfterSpend({
  summary,
  entries,
  today,
  amountPaise,
  existing,
}: {
  summary: TrackerSummary;
  entries: readonly LocalEntry[];
  today: LocalDate;
  amountPaise: number;
  /** The entry being changed, as saved now. */
  existing?: LocalEntry;
}): number | null {
  if (summary.outdated) return null;
  let left = localSummary(summary, entries, today).leftPaise - amountPaise;
  // A rejected entry was never counted; any other one gives its old amount back first.
  if (existing && existing.syncState !== 'rejected') {
    const onPhone = existing.occurredAt > Date.parse(summary.asOf);
    const known = onPhone
      ? entries.some((e) => e.id === existing.id)
      : existing.syncState === 'synced' &&
        existing.occurredAt > Date.parse(summary.balanceUpdatedAt);
    if (!known) return null;
    left += existing.amountPaise;
  }
  return left < 0 ? null : left;
}
