import type { LocalDate } from '@paisaroll/engine';
import type { Tx } from '../../core/db';
import { unpaidBillName } from '../bills';
import type { Kind } from './catalogue';
import { shortDate } from './rules';
import type { NotificationRow } from './store';

/**
 * The values a push's placeholders need, read when it is sent from what its dedupe key names (for
 * example `N07:<bill id>:<due date>`), so nothing extra is stored. Null: the message is no longer
 * due and is skipped (G5: a bill marked paid, skipped or deleted).
 */
export async function paramsFor(
  tx: Tx,
  row: NotificationRow & { kind: Kind },
  today: LocalDate,
): Promise<Record<string, string> | null> {
  if (row.kind === 'N07' || row.kind === 'N08') {
    const [, billId, due] = row.dedupeKey.split(':');
    if (!billId || !due) return null;
    const name = await unpaidBillName(tx, row.userId, billId, due as LocalDate);
    return name === null ? null : { bill: name, date: shortDate(due, today), id: billId };
  }
  return {};
}

/** Fills `{name}` placeholders; null when one has no value. */
export function fill(text: string, params: Record<string, string>): string | null {
  let missing = false;
  const out = text.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = params[k];
    if (v === undefined) missing = true;
    return v ?? '';
  });
  return missing ? null : out;
}
