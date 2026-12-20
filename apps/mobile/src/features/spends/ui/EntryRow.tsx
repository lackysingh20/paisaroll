/**
 * ListRow, entry variant (components.md §11): "Lunch · Food · 1:15 pm · −₹250", read as one
 * element. Pending rows say "Waiting to sync"; rejected rows show why, with Fix and Delete, and are
 * never dropped silently (offline-sync §6).
 */
import { amountToWords, paise, type LocalDate } from '@paisaroll/engine';
import { AmountText, Button, Text, useTheme } from '@paisaroll/ui';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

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
  const { colors } = useTheme();
  const labels = useDateLabels();
  const income = entry.type === 'income';
  const invested = entry.type === 'investment';
  const what = income
    ? t(`incomeKinds.${entry.incomeKind ?? 'other'}`)
    : invested
      ? t('entry.investment')
      : t(`categories.${entry.category ?? 'other'}`);
  const title = entry.note ?? what;
  const time = labels.time(entry.occurredAt);
  const words = amountToWords(paise(entry.amountPaise));
  const pending = entry.syncState === 'pending';
  const rejected = entry.syncState === 'rejected';
  const a11y = [
    t(income ? 'entry.incomeA11y' : invested ? 'entry.investedA11y' : 'entry.spentA11y', {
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
    <View style={styles.root}>
      <Pressable
        accessible
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={a11y}
        disabled={!onPress}
        onPress={onPress}
        style={({ pressed }) => [
          styles.row,
          { backgroundColor: pressed ? colors.tint : 'transparent' },
        ]}
        testID={`entry-${entry.id}`}
      >
        <View style={styles.text}>
          <Text variant="headline" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="subhead" color="text.2">
            {entry.note ? `${what} · ${time}` : time}
          </Text>
          {pending ? (
            <View style={styles.chip} testID="waiting-to-sync">
              <SymbolView
                name={{ ios: 'clock', android: 'schedule' }}
                size={14}
                tintColor={colors['text.2']}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
              <Text variant="footnote" color="text.2">
                {t('entry.waiting')}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.amount}>
          <Text variant="amountM" color={income ? 'success' : 'ink'} importantForAccessibility="no">
            {income ? '+' : '−'}
          </Text>
          <AmountText paise={paise(entry.amountPaise)} color={income ? 'success' : 'ink'} />
        </View>
      </Pressable>
      {rejected ? (
        <View style={styles.reject}>
          <Text variant="footnote" color="error">
            {t(`entry.reject.${rejectKey(entry.rejectCode)}`)}
          </Text>
          <View style={styles.actions}>
            {onPress ? (
              <Button label={t('entry.fix')} variant="secondary" onPress={onPress} />
            ) : null}
            {onDelete ? (
              <Button label={t('entry.delete')} variant="text" onPress={onDelete} />
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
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

const styles = StyleSheet.create({
  root: { gap: 4 },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  text: { flex: 1, gap: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  amount: { flexDirection: 'row', alignItems: 'baseline' },
  reject: { gap: 8, paddingBottom: 8 },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
