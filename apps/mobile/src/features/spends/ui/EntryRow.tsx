/**
 * A local entry as `@paisaroll/ui`'s EntryRow (ListRow, entry variant, components.md §11): this file
 * only turns the outbox entry and the reject code into translated text.
 */
import { amountToWords, paise, type LocalDate } from '@paisaroll/engine';
import { EntryRow as UiEntryRow, Text } from '@paisaroll/ui';
import { useTranslation } from 'react-i18next';

import type { LocalEntry } from '@/core/outbox';
import { SPENDS } from '../strings';
import { useDateLabels } from './labels';

const REJECT_KEYS = [
  'cycle_closed',
  'entry_date_in_future',
  'read_only_entry',
  'tracker_not_set_up',
] as const;
type RejectKey = (typeof REJECT_KEYS)[number] | 'other';

export function rejectKey(code: string | null): RejectKey {
  return (REJECT_KEYS as readonly string[]).includes(code ?? '') ? (code as RejectKey) : 'other';
}

export interface EntryRowProps {
  entry: LocalEntry;
  /** Opens the entry to edit; omitted for read-only (closed cycle) rows. */
  onPress?: () => void;
  onDelete?: () => void;
}

export function EntryRow({ entry, onPress, onDelete }: EntryRowProps) {
  const { t } = useTranslation(SPENDS);
  const labels = useDateLabels();
  const income = entry.type === 'income';
  const what = income
    ? t(`incomeKinds.${entry.incomeKind ?? 'other'}`)
    : t(`categories.${entry.category ?? 'other'}`);
  const title = entry.note ?? what;
  const time = labels.time(entry.occurredAt);
  const words = amountToWords(paise(entry.amountPaise));
  const pending = entry.syncState === 'pending';
  const rejected = entry.syncState === 'rejected';
  const a11y = [
    t(income ? 'entry.incomeA11y' : 'entry.spentA11y', {
      label: title,
      category: what,
      kind: what,
      time,
      amount: words,
    }),
    pending ? t('entry.waitingA11y') : null,
    rejected ? `${t('entry.rejected')}. ${t(`entry.reject.${rejectKey(entry.rejectCode)}`)}` : null,
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <UiEntryRow
      title={title}
      subtitle={entry.note ? `${what} · ${time}` : time}
      amount={paise(entry.amountPaise)}
      direction={income ? 'in' : 'out'}
      accessibilityLabel={a11y}
      pendingLabel={pending ? t('entry.waiting') : undefined}
      rejected={
        rejected
          ? {
              message: t(`entry.reject.${rejectKey(entry.rejectCode)}`),
              fixLabel: t('entry.fix'),
              deleteLabel: t('entry.delete'),
            }
          : undefined
      }
      onPress={onPress}
      onDelete={onDelete}
      testID={`entry-${entry.id}`}
    />
  );
}

/** Rows grouped under a day heading ("Today", "Sat 28 Nov"). */
export function DayHeading({ day, today }: { day: LocalDate; today: LocalDate }) {
  const labels = useDateLabels();
  return (
    <Text variant="subhead" color="text.2" accessibilityRole="header">
      {labels.day(day, today)}
    </Text>
  );
}
