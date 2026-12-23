/**
 * Properties for the entry events (events.md §4.4). Money goes only as a band, never as an amount
 * (events.md §3 rule 2); notes and other free text are never sent.
 */
import { daysBetween, localDate } from '@paisaroll/engine';

import type { EntryPatch, LocalEntry } from '@/core/outbox';
import { amountBand } from '@/features/emi/model/calculator';

type Entry = Pick<LocalEntry, 'type' | 'category' | 'source' | 'amountPaise' | 'entryDate'>;

/** The catalogue's `type`: the phone's `expense` is a `spend`; salary counts as income. */
export function eventType(
  type: LocalEntry['type'],
): Exclude<LocalEntry['type'], 'expense' | 'salary'> | 'spend' | 'income' {
  if (type === 'expense') return 'spend';
  if (type === 'salary') return 'income';
  return type;
}

export function entryAddedProps(entry: Entry, ctx: { today: string; offline: boolean }) {
  return {
    type: eventType(entry.type),
    category: entry.category,
    // events.md lists manual, voice, text, statement and bill; a system entry isn't the user's (E28).
    source: entry.source === 'system' ? null : entry.source,
    amount_band: amountBand(entry.amountPaise),
    offline: ctx.offline,
    backdated: entry.entryDate < ctx.today,
  };
}

/** PROPOSED field names: `amount`, `note`, `category`, `source` (income kind), `date`. */
export function entryEditedProps(before: LocalEntry, patch: EntryPatch) {
  const fields: string[] = [];
  if (patch.amountPaise !== undefined && patch.amountPaise !== before.amountPaise)
    fields.push('amount');
  if (patch.note !== undefined && (patch.note ?? null) !== before.note) fields.push('note');
  const categoryChanged = patch.category !== undefined && patch.category !== before.category;
  if (categoryChanged) fields.push('category');
  if (patch.incomeKind !== undefined && patch.incomeKind !== before.incomeKind)
    fields.push('source');
  if (patch.entryDate !== undefined && patch.entryDate !== before.entryDate) fields.push('date');
  return { fields, category_changed: categoryChanged };
}

/** PROPOSED (events.md names `age_days` band but not its values): days since the entry's date. */
export function ageDaysBand(entryDate: string, today: string): string {
  const days = daysBetween(localDate(entryDate), localDate(today));
  if (days <= 0) return '0';
  if (days < 7) return '1_6';
  if (days < 30) return '7_29';
  return '30_plus';
}

export function entryDeletedProps(entry: Pick<LocalEntry, 'type' | 'entryDate'>, today: string) {
  return { type: eventType(entry.type), age_days: ageDaysBand(entry.entryDate, today) };
}

/** The summary's outdated reason as the catalogue names it. */
export function outdatedReason(
  outdated: 'salary_not_credited' | 'stale',
): 'salary_day' | 'eight_days' {
  return outdated === 'salary_not_credited' ? 'salary_day' : 'eight_days';
}
