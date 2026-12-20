/**
 * P-Entry (PRD §6.8): add or edit a spend or income. Keypad first, then category, then Save. Saves
 * to the outbox, so it works offline; returns with a toast and a light haptic.
 */
import {
  addDays,
  amountToWords,
  formatInr,
  paise,
  type CategoryId,
  type LocalDate,
} from '@paisaroll/engine';
import { Button, ChipGroup, Screen, Text, TextField, haptic } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { track } from '@/core/telemetry/analytics';
import { ConfirmSheet } from '@/features/reveal/ui/ConfirmSheet';

import { useTrackerSummary } from './data/hooks';
import { useOutbox, type LocalEntry } from '@/core/outbox';
import type { IncomeKind } from '@/core/db/schema';
import { allowedEntryDates, istToday, salaryDayOf } from './model/dates';
import { entryAddedProps, entryDeletedProps, entryEditedProps } from './model/events';
import { amountError, NOTE_MAX, noteError, suggestCategory, topCategories } from './model/form';
import { SPENDS } from './strings';
import { AmountField } from './ui/AmountField';
import { CategoryPicker } from './ui/CategoryPicker';
import { DateField } from './ui/DateField';
import { showToast } from './ui/Toast';

const INCOME_KINDS: readonly IncomeKind[] = ['bonus', 'freelance', 'gift', 'refund', 'other'];
/** Entries kept on the phone: this cycle and the one before (offline-sync §3). */
const RECENT_DAYS = 62;

export interface EntryScreenProps {
  /** New entry of this type; ignored when `id` is given. */
  type?: 'expense' | 'income';
  /** Edit this entry. */
  id?: string;
  /** For tests. */
  now?: () => number;
}

export function EntryScreen({ type = 'expense', id, now = Date.now }: EntryScreenProps) {
  const { t } = useTranslation(SPENDS);
  const outbox = useOutbox();
  const { state } = useTrackerSummary(outbox);
  const today = istToday(now());
  const existing = id ? outbox?.getEntry(id) : undefined;
  const kind: 'expense' | 'income' = existing
    ? existing.type === 'income'
      ? 'income'
      : 'expense'
    : type;

  const [amount, setAmount] = useState<number | null>(existing?.amountPaise ?? null);
  const [note, setNote] = useState(existing?.note ?? '');
  const [category, setCategory] = useState<CategoryId | null>(existing?.category ?? null);
  const [picked, setPicked] = useState(existing !== undefined);
  const [incomeKind, setIncomeKind] = useState<IncomeKind | null>(existing?.incomeKind ?? null);
  const [date, setDate] = useState<LocalDate>((existing?.entryDate as LocalDate) ?? today);
  const [amountLeft, setAmountLeft] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const salaryDay = state.kind === 'ready' ? salaryDayOf(state.summary.cycle) : null;
  const dates = useMemo(() => {
    const allowed = salaryDay ? allowedEntryDates(today, salaryDay) : [today];
    // A rejected entry's date may be outside the window: keep it shown so it can be changed.
    return allowed.includes(date) ? allowed : [date, ...allowed];
  }, [salaryDay, today, date]);
  const { top, more } = useMemo(
    () =>
      topCategories(outbox?.listEntries({ from: addDays(today, -RECENT_DAYS), to: today }) ?? []),
    [outbox, today],
  );

  const errors = {
    amount: amountError(amount),
    note: noteError(note),
    category: kind === 'expense' && !category ? 'required' : null,
    incomeKind: kind === 'income' && !incomeKind ? 'required' : null,
  };
  const amountMessage =
    (submitted || amountLeft) && errors.amount
      ? t(
          errors.amount === 'required'
            ? 'form.amountRequired'
            : errors.amount === 'tooSmall'
              ? 'form.amountTooSmall'
              : 'form.amountTooLarge',
        )
      : null;

  function onNote(text: string) {
    setNote(text);
    // A word from the dictionary picks the category until the user picks one (categories §9).
    const suggestion = kind === 'expense' && !picked ? suggestCategory(text) : null;
    if (suggestion) setCategory(suggestion);
  }

  function save() {
    setSubmitted(true);
    if (!outbox || Object.values(errors).some(Boolean) || amount === null) {
      haptic('error');
      return;
    }
    const trimmed = note.trim();
    const offline = state.kind === 'offline' || (state.kind === 'ready' && state.offline);
    if (existing) {
      const patch = {
        amountPaise: amount,
        note: trimmed || null,
        entryDate: date,
        ...(kind === 'expense' ? { category: category! } : { incomeKind: incomeKind! }),
      };
      outbox.updateEntry(existing.id, patch);
      track('entry_edited', entryEditedProps(existing, patch));
      haptic('spendSaved');
      showToast(t('form.updated'));
    } else {
      const entry = outbox.createEntry(
        kind === 'expense'
          ? {
              type: 'expense',
              amountPaise: amount,
              category: category!,
              entryDate: date,
              source: 'manual',
              ...(trimmed ? { note: trimmed } : {}),
            }
          : {
              type: 'income',
              amountPaise: amount,
              incomeKind: incomeKind!,
              entryDate: date,
              source: 'manual',
              ...(trimmed ? { note: trimmed } : {}),
            },
      );
      track('entry_added', entryAddedProps(entry, { today, offline }));
      haptic('spendSaved');
      announceSaved(t, amount, offline);
    }
    router.back();
  }

  function remove() {
    if (!outbox || !existing) return;
    outbox.deleteEntry(existing.id);
    track('entry_deleted', entryDeletedProps(existing, today));
    setConfirmDelete(false);
    showToast(t('form.deleted'));
    router.back();
  }

  const title = existing
    ? t(kind === 'income' ? 'form.editIncome' : 'form.editSpend')
    : t(kind === 'income' ? 'form.newIncome' : 'form.newSpend');

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
        <Button variant="text" label={t('form.close')} onPress={() => router.back()} />
      </View>
      <AmountField
        label={t('form.amount')}
        value={amount}
        onChange={setAmount}
        onBlur={() => setAmountLeft(true)}
        a11yLabel={(_, amountWords) => t('form.amountA11y', { amount: amountWords })}
        error={amountMessage}
        autoFocus={!existing}
        testID="entry-amount"
      />
      {kind === 'income' ? (
        <View style={styles.group}>
          <Text variant="subhead">{t('form.source')}</Text>
          <ChipGroup<IncomeKind>
            label={t('form.source')}
            options={INCOME_KINDS.map((k) => ({ value: k, label: t(`incomeKinds.${k}`) }))}
            value={incomeKind}
            onChange={setIncomeKind}
          />
          {submitted && errors.incomeKind ? (
            <Text variant="footnote" color="error" accessibilityLiveRegion="polite">
              {t('form.sourceRequired')}
            </Text>
          ) : null}
        </View>
      ) : null}
      <TextField
        label={t('form.note')}
        optionalText={t('form.optional')}
        helper={t('form.noteHelper')}
        value={note}
        onChangeText={onNote}
        maxLength={NOTE_MAX + 1}
        error={errors.note ? t('form.noteTooLong') : undefined}
        testID="entry-note"
      />
      {kind === 'expense' ? (
        <CategoryPicker
          top={top}
          more={more}
          value={category}
          onChange={(c) => {
            setPicked(true);
            setCategory(c);
          }}
          error={submitted && errors.category ? t('form.categoryRequired') : null}
        />
      ) : null}
      <DateField value={date} options={dates} today={today} onChange={setDate} />
      <Button label={t('form.save')} onPress={save} testID="entry-save" />
      {existing ? (
        <Button
          variant="text"
          label={t('entry.delete')}
          onPress={() => setConfirmDelete(true)}
          testID="entry-delete"
        />
      ) : null}
      {existing ? (
        <ConfirmSheet
          visible={confirmDelete}
          title={t(kind === 'income' ? 'entry.deleteIncomeTitle' : 'entry.deleteTitle')}
          body={t('entry.deleteBody')}
          cancelLabel={t('entry.deleteCancel')}
          confirmLabel={t('entry.deleteConfirm')}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={remove}
          testID="delete"
        />
      ) : null}
    </Screen>
  );
}

/** "Saved ₹250", read as "Saved two hundred fifty rupees"; offline: "Saved. Waiting to sync". */
export function announceSaved(
  t: ReturnType<typeof useTranslation<typeof SPENDS>>['t'],
  amountPaise: number,
  offline: boolean,
) {
  if (offline) return showToast(t('form.savedOffline'));
  showToast(
    t('form.saved', { amount: formatInr(paise(amountPaise)) }),
    t('form.saved', { amount: amountToWords(paise(amountPaise)) }),
  );
}

/** For the list screens: an entry the phone may change (not salary, bill or goal rows). */
export function isEditable(e: LocalEntry): boolean {
  return e.type === 'expense' || e.type === 'income';
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  group: { gap: 8 },
});
