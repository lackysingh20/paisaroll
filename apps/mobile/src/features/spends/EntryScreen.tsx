/**
 * P-Entry (PRD §6.8): add or edit a spend, income or investment (investment and the refund's
 * category are PROPOSED, categories §8.3–§8.4). Keypad first, then category, then Save. Saves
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
import {
  Button,
  ChipGroup,
  Screen,
  Text,
  TextField,
  haptic,
  Lottie,
  AmountInput,
  showToast,
  StatusText,
  type FieldRef,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useMemo, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { track } from '@/core/telemetry/analytics';

import successTick from '../../../assets/art/lottie/success-tick.json';
import { deleteWithUndo } from './data/deletes';
import { useLiveOutbox, useTrackerSummary } from './data/hooks';
import { useOutbox, type LocalEntry, type Outbox } from '@/core/outbox';
import type { IncomeKind } from '@/core/db/schema';
import { allowedEntryDates, istToday, salaryDayOf } from './model/dates';
import { entryAddedProps, entryEditedProps } from './model/events';
import {
  amountError,
  mostUsedCategory,
  NOTE_MAX,
  noteError,
  suggestCategory,
  topCategories,
} from './model/form';
import { leftAfterSpend } from './model/left-after';
import { SPENDS } from './strings';
import { CategoryPicker } from './ui/CategoryPicker';
import { DateField } from './ui/DateField';
import { LeftAfter } from './ui/LeftAfter';

const INCOME_KINDS: readonly IncomeKind[] = ['bonus', 'freelance', 'gift', 'refund', 'other'];
/** Entries kept on the phone: this cycle and the one before (offline-sync §3). */
const RECENT_DAYS = 62;

type EntryKind = 'expense' | 'income' | 'investment';

export interface EntryScreenProps {
  /** New entry of this type; ignored when `id` is given. */
  type?: EntryKind;
  /** Edit this entry. */
  id?: string;
  /** For tests. */
  now?: () => number;
}

export function EntryScreen({ type = 'expense', id, now = Date.now }: EntryScreenProps) {
  const { t } = useTranslation(SPENDS);
  const outbox = useOutbox();
  const live = useLiveOutbox(outbox);
  const { state } = useTrackerSummary(outbox);
  const today = istToday(now());
  const existing = id ? outbox?.getEntry(id) : undefined;
  const kind: EntryKind = existing
    ? existing.type === 'income' || existing.type === 'investment'
      ? existing.type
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
  const [notSaved, setNotSaved] = useState(false);
  // The first field in error gets focus (accessibility.md §3.4).
  const amountField = useRef<FieldRef>(null);
  const noteField = useRef<FieldRef>(null);

  const salaryDay = state.kind === 'ready' ? salaryDayOf(state.summary.cycle) : null;
  const dates = useMemo(() => {
    const allowed = salaryDay ? allowedEntryDates(today, salaryDay) : [today];
    // A rejected entry's date may be outside the window: keep it shown so it can be changed.
    return allowed.includes(date) ? allowed : [date, ...allowed];
  }, [salaryDay, today, date]);
  const { top, more, mostUsed } = useMemo(() => {
    const recent = outbox?.listEntries({ from: addDays(today, -RECENT_DAYS), to: today }) ?? [];
    return { ...topCategories(recent), mostUsed: mostUsedCategory(recent) };
  }, [outbox, today]);
  // A new spend starts on the most-used category (components.md §12, PROPOSED).
  const [preselected, setPreselected] = useState(false);
  if (!preselected && !existing && kind === 'expense' && mostUsed) {
    setPreselected(true);
    setCategory(mostUsed);
  }

  // A refund names the category it came back to (categories §8.3).
  const refund = kind === 'income' && incomeKind === 'refund';
  const errors = {
    amount: amountError(amount),
    note: noteError(note),
    category: (kind === 'expense' || refund) && !category ? 'required' : null,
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

  // EN1: income and investments don't come out of what's left until salary (summary.ts).
  const leftAfter =
    kind === 'expense' && amount !== null && !errors.amount && state.kind === 'ready'
      ? leftAfterSpend({
          summary: state.summary,
          entries: live?.listEntries({ from: state.summary.cycle.start, to: today }) ?? [],
          today,
          amountPaise: amount,
          existing,
        })
      : null;

  function onNote(text: string) {
    setNote(text);
    // A word from the dictionary picks the category until the user picks one (categories §9);
    // with no match, a new spend goes back to the most-used one (components.md §12, PROPOSED).
    if (kind !== 'expense' || picked) return;
    const suggestion = suggestCategory(text) ?? (existing ? null : mostUsed);
    if (suggestion) setCategory(suggestion);
  }

  function save() {
    setSubmitted(true);
    if (!outbox || Object.values(errors).some(Boolean) || amount === null) {
      if (errors.amount) amountField.current?.focus();
      // On income what is asked above the note comes first.
      else if (errors.note && !(kind === 'income' && (errors.incomeKind || errors.category)))
        noteField.current?.focus();
      haptic('error');
      return;
    }
    setNotSaved(false);
    try {
      write(outbox, amount);
    } catch {
      setNotSaved(true); // the phone's storage is full: nothing was saved, and the form stays
      haptic('error');
      return;
    }
    router.back();
  }

  function write(outbox: Outbox, amount: number) {
    const trimmed = note.trim();
    const offline = state.kind === 'offline' || (state.kind === 'ready' && state.offline);
    if (existing) {
      const patch = {
        amountPaise: amount,
        note: trimmed || null,
        entryDate: date,
        ...(kind === 'expense' ? { category: category! } : {}),
        ...(kind === 'income' ? { incomeKind: incomeKind! } : {}),
        ...(refund ? { category: category! } : {}),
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
          : kind === 'income'
            ? {
                type: 'income',
                amountPaise: amount,
                incomeKind: incomeKind!,
                ...(refund ? { category: category! } : {}),
                entryDate: date,
                source: 'manual',
                ...(trimmed ? { note: trimmed } : {}),
              }
            : {
                type: 'investment',
                amountPaise: amount,
                entryDate: date,
                source: 'manual',
                ...(trimmed ? { note: trimmed } : {}),
              },
      );
      track('entry_added', entryAddedProps(entry, { today, offline }));
      haptic('spendSaved');
      announceSaved(t, amount, offline);
    }
  }

  function remove() {
    if (!outbox || !existing) return;
    deleteWithUndo(outbox, existing, today);
    router.back();
  }

  const titles = existing
    ? ({
        expense: 'form.editSpend',
        income: 'form.editIncome',
        investment: 'form.editInvestment',
      } as const)
    : ({
        expense: 'form.newSpend',
        income: 'form.newIncome',
        investment: 'form.newInvestment',
      } as const);
  const title = t(titles[kind]);

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
        <Button variant="text" label={t('form.close')} onPress={() => router.back()} />
      </View>
      <AmountInput
        ref={amountField}
        label={t('form.amount')}
        value={amount}
        onChange={setAmount}
        onBlur={() => setAmountLeft(true)}
        a11yLabel={(_, amountWords) => t('form.amountA11y', { amount: amountWords })}
        error={amountMessage}
        autoFocus={!existing}
        testID="entry-amount"
      />
      {leftAfter !== null ? (
        <LeftAfter
          leftPaise={leftAfter}
          changed={amount !== (existing?.amountPaise ?? null)}
          testID="entry-left-after"
        />
      ) : null}
      {kind === 'income' ? (
        <View style={styles.group}>
          <Text variant="subhead">{t('form.source')}</Text>
          <ChipGroup<IncomeKind>
            label={t('form.source')}
            options={INCOME_KINDS.map((k) => ({ value: k, label: t(`incomeKinds.${k}`) }))}
            value={incomeKind}
            onChange={setIncomeKind}
            testID="entry-source"
          />
          {submitted && errors.incomeKind ? (
            <StatusText tone="error" variant="footnote" text={t('form.sourceRequired')} />
          ) : null}
        </View>
      ) : null}
      {refund ? (
        <CategoryPicker
          label={t('form.refundCategory')}
          top={top}
          more={more}
          value={category}
          onChange={setCategory}
          error={submitted && errors.category ? t('form.refundCategoryRequired') : null}
        />
      ) : null}
      <TextField
        ref={noteField}
        label={t('form.note')}
        optionalText={t('form.optional')}
        helper={t('form.noteHelper')}
        value={note}
        onChangeText={onNote}
        maxLength={NOTE_MAX + 1}
        onSubmitEditing={save}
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
      {notSaved ? <StatusText tone="error" text={t('form.notSaved')} /> : null}
      <Button label={t('form.save')} onPress={save} testID="entry-save" />
      {existing ? (
        <Button variant="text" label={t('entry.delete')} onPress={remove} testID="entry-delete" />
      ) : null}
    </Screen>
  );
}

/**
 * "Saved ₹250" with the success tick, read as "Saved two hundred fifty rupees"; offline: "Saved.
 * Waiting to sync". PROPOSED: no tick offline, since the entry isn't on the server yet.
 */
export function announceSaved(
  t: ReturnType<typeof useTranslation<typeof SPENDS>>['t'],
  amountPaise: number,
  offline: boolean,
) {
  if (offline) return showToast(t('form.savedOffline'));
  showToast(
    t('form.saved', { amount: formatInr(paise(amountPaise)) }),
    t('form.saved', { amount: amountToWords(paise(amountPaise)) }),
    <Lottie source={successTick} size={24} testID="toast-tick" />,
  );
}

/** For the list screens: an entry the phone may change (not salary, bill or goal rows). */
export function isEditable(e: LocalEntry): boolean {
  return e.type === 'expense' || e.type === 'income' || e.type === 'investment';
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  group: { gap: 8 },
});
