/**
 * Delete with Undo (PRD §6.8; CL 98, Q33). The entry is hidden at once (`useLiveOutbox` leaves it
 * out) and "Deleted ₹250 · Undo" shows. The outbox gets the delete only when that toast closes
 * without Undo, so an undone delete never leaves the phone. If the app is closed first, the entry
 * is still there.
 */
import { amountToWords, formatInr, paise, type LocalDate } from '@paisaroll/engine';
import { showToast } from '@paisaroll/ui';

import { i18n } from '@/core/i18n';
import type { LocalEntry, Outbox } from '@/core/outbox';
import { track } from '@/core/telemetry/analytics';

import { entryDeletedProps } from '../model/events';
import { SPENDS } from '../strings';

const hidden = new Set<string>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Its toast is still open. */
export const isBeingDeleted = (id: string): boolean => hidden.has(id);

export function subscribeDeletes(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function deleteWithUndo(outbox: Outbox, entry: LocalEntry, today: LocalDate): void {
  const amount = paise(entry.amountPaise);
  const text = (value: string) => i18n.t('form.deleted', { ns: SPENDS, amount: value });
  const show = () => {
    hidden.delete(entry.id);
    notify();
  };
  hidden.add(entry.id);
  notify();
  showToast(text(formatInr(amount)), text(amountToWords(amount)), {
    label: i18n.t('form.undo', { ns: SPENDS }),
    onPress: show,
    onClose: () => {
      try {
        outbox.deleteEntry(entry.id);
        track('entry_deleted', entryDeletedProps(entry, today));
      } catch {
        // Signed out within the 5 seconds: the phone's database is closed, so nothing is deleted.
      }
      show();
    },
  });
}
