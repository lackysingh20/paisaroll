/**
 * A phone entry as `@paisaroll/ui`'s EntryRow (components.md §11): the words, the sync state and
 * the reject reason (offline-sync §6) come from the Spends strings, so the shared row stays
 * string-free.
 */
import { amountToWords, paise, type LocalDate } from '@paisaroll/engine';
import { EntryRow, Text, categoryIcons } from '@paisaroll/ui';
import { useTranslation } from 'react-i18next';

import type { LocalEntry } from '@/core/outbox';
import { SPENDS } from '../strings';
import { useDateLabels } from './labels';
import { SwipeRow } from './SwipeRow';

const REJECT_KEYS = [
  'cycle_closed',
  'entry_date_in_future',
  'read_only_entry',
  'tracker_not_set_up',
] as const;
type RejectKey = (typeof REJECT_KEYS)[number] | 'other';

function rejectKey(code: string | null): RejectKey {
  return (REJECT_KEYS as readonly string[]).includes(code ?? '') ? (code as RejectKey) : 'other';
}

export interface LocalEntryRowProps {
  entry: LocalEntry;
  /** Opens the entry to edit; omitted for read-only (closed cycle) rows. */
  onPress?: () => void;
  /** With `onPress`, also puts Edit and Delete behind the row (SP1). */
  onDelete?: () => void;
}

export function LocalEntryRow({ entry, onPress, onDelete }: LocalEntryRowProps) {
  const { t } = useTranslation(SPENDS);
  const labels = useDateLabels();
  const income = entry.type === 'income';
  const invested = entry.type === 'investment';
  const what = income
    ? t(`incomeKinds.${entry.incomeKind ?? 'other'}`)
    : invested
      ? t('entry.investment')
      : t(`categories.${entry.category ?? 'other'}`);
  // PROPOSED: income and investments have no category, so no icon in categories.md §2.
  const icon = income
    ? 'payments'
    : invested
      ? 'savings'
      : categoryIcons[entry.category ?? 'other'];
  const title = entry.note ?? what;
  const time = labels.time(entry.occurredAt);
  const words = amountToWords(paise(entry.amountPaise));
  const pending = entry.syncState === 'pending';
  const rejected = entry.syncState === 'rejected';
  const reason = t(`entry.reject.${rejectKey(entry.rejectCode)}`);
  const a11y = [
    t(income ? 'entry.incomeA11y' : invested ? 'entry.investedA11y' : 'entry.spentA11y', {
      label: title,
      category: what,
      kind: what,
      time,
      amount: words,
    }),
    pending ? t('entry.waitingA11y') : null,
    rejected ? `${t('entry.rejected')}. ${reason}` : null,
  ]
    .filter(Boolean)
    .join('. ');

  const edit = onPress && { label: t('entry.edit'), onPress };
  const remove = onDelete && { label: t('entry.delete'), onPress: onDelete };
  const row = (
    <EntryRow
      icon={icon}
      title={title}
      subtitle={entry.note ? `${what} · ${time}` : time}
      amount={paise(entry.amountPaise)}
      direction={income ? 'in' : 'out'}
      accessibilityLabel={a11y}
      pendingLabel={pending ? t('entry.waiting') : undefined}
      rejected={
        rejected
          ? { message: reason, fixLabel: t('entry.fix'), deleteLabel: t('entry.delete') }
          : undefined
      }
      onPress={onPress}
      onDelete={onDelete}
      actions={
        edit && remove
          ? [
              { name: 'edit', ...edit },
              { name: 'delete', ...remove },
            ]
          : undefined
      }
      testID={`entry-${entry.id}`}
    />
  );
  if (!edit || !remove) return row;
  return (
    <SwipeRow edit={edit} remove={remove} testID={`entry-${entry.id}`}>
      {row}
    </SwipeRow>
  );
}

/** Rows grouped under a day heading ("Today", "Sat 28 Nov"). */
export function DayHeading({ day, today }: { day: LocalDate; today: LocalDate }) {
  const labels = useDateLabels();
  return (
    <Text
      variant="subhead"
      color="text.2"
      accessibilityRole="header"
      accessibilityLabel={labels.spoken.day(day, today)}
    >
      {labels.day(day, today)}
    </Text>
  );
}
