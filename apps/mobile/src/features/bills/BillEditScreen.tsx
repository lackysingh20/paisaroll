/**
 * P-BillEdit (PRD §6.17): name (shown in reminders), amount ₹1–₹10,00,000, due day 1–31 (31 = the
 * month's last day), repeat monthly (on), category (Bills by default; Rent and EMIs first), remind
 * me (on), Delete. Opened from P-Bills, or from P-EMI with EMIs and the EMI filled in. Needs
 * internet: offline keeps the input and says so.
 */
import {
  Loaded,
  Button,
  ChipGroup,
  Screen,
  SkeletonBlock,
  Text,
  TextField,
  haptic,
  ConfirmSheet,
  AmountInput,
  showToast,
  categoryIcons,
  StatusText,
  type ChipGroupRef,
  type FieldRef,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ApiError, unwrap, type components } from '@/core/api';
import { useOnline } from '@/core/network/useOnline';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry/analytics';
import { errorShownOf, useErrorShown, type ErrorShown } from '@/core/telemetry/screens';
import { remoteErrorShown } from '@/features/goals/data/goals';
import type { LoanType } from '@/features/emi/model/calculator';
import { errorCode } from '@/features/spends/data/remote';
import { amountError } from '@/features/spends/model/form';
import { SPENDS } from '@/features/spends/strings';

import { useBills } from './data/bills';
import {
  billCategories,
  dueDayError,
  nameError,
  type Bill,
  type BillCategory,
} from './model/bills';
import { BILLS } from './strings';
import { SwitchRow } from './ui/SwitchRow';

const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1));

export interface BillEditScreenProps {
  id?: string;
  /** From P-EMI: category EMIs and the EMI as the amount (PRD §11 rule 5), and its loan type. */
  prefill?: { category?: BillCategory; amountPaise?: number; emiLoanType?: LoanType };
}

export function BillEditScreen({ id, prefill }: BillEditScreenProps) {
  const { t } = useTranslation(BILLS);
  const { state, refresh } = useBills();
  const existing = id && state.kind === 'ready' ? state.data.find((b) => b.id === id) : undefined;
  useErrorShown(id ? remoteErrorShown(state) : null);
  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t(id ? 'edit.editTitle' : 'edit.newTitle')}
        </Text>
        <Button variant="text" label={t('close')} onPress={() => router.back()} />
      </View>
      <Loaded
        skeleton={
          id && !existing && state.kind === 'loading' ? <SkeletonBlock height={200} /> : null
        }
      >
        {id && !existing && (state.kind === 'offline' || state.kind === 'error') ? (
          <View style={styles.gap}>
            <StatusText text={t(state.kind === 'offline' ? 'offlineNoCopy' : 'error')} />
            <Button variant="secondary" label={t('retry')} onPress={refresh} />
          </View>
        ) : id && !existing ? (
          <Text variant="body">{t('edit.notFound')}</Text>
        ) : (
          <Form key={existing?.id ?? 'new'} existing={existing} prefill={prefill} />
        )}
      </Loaded>
    </Screen>
  );
}

function Form({
  existing,
  prefill,
}: {
  existing?: Bill;
  prefill?: BillEditScreenProps['prefill'];
}) {
  const { t } = useTranslation(BILLS);
  const { t: ts } = useTranslation(SPENDS);
  const { api } = useSession();
  const [name, setName] = useState(existing?.name ?? '');
  const [amount, setAmount] = useState<number | null>(
    existing?.amountPaise ?? prefill?.amountPaise ?? null,
  );
  const [dueDay, setDueDay] = useState<number | null>(existing?.dueDay ?? null);
  const [repeats, setRepeats] = useState(existing?.repeatsMonthly ?? true);
  const [category, setCategory] = useState<BillCategory>(
    existing?.category ?? prefill?.category ?? 'bills',
  );
  const [remind, setRemind] = useState(existing?.remind ?? true);
  const [submitted, setSubmitted] = useState(false);
  // The first field in error gets focus (accessibility.md §3.4).
  const nameField = useRef<FieldRef>(null);
  const amountField = useRef<FieldRef>(null);
  const dueDayField = useRef<ChipGroupRef>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(problem ? failure : null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const online = useOnline();

  const errors = {
    name: nameError(name),
    amount: amountError(amount),
    dueDay: dueDayError(dueDay),
  };

  function fail(e: unknown) {
    setFailure(errorShownOf(e));
    setProblem(
      errorCode(e) === 'network'
        ? t('edit.offline')
        : e instanceof ApiError && e.message
          ? e.message
          : t('error'),
    );
    haptic('error');
  }

  async function save() {
    setSubmitted(true);
    if (errors.name || errors.amount || errors.dueDay || amount === null || dueDay === null) {
      (errors.name ? nameField : errors.amount ? amountField : dueDayField).current?.focus();
      haptic('error');
      return;
    }
    const input: components['schemas']['BillInput'] = {
      name: name.trim(),
      amountPaise: amount,
      dueDay,
      repeatsMonthly: repeats,
      category,
      remind,
    };
    setSaving(true);
    setProblem(null);
    try {
      if (existing) {
        const patch = Object.fromEntries(
          Object.entries(input).filter(([k, v]) => existing[k as keyof Bill] !== v),
        ) as components['schemas']['BillUpdate'];
        await unwrap(
          api.PATCH('/bills/{id}', { params: { path: { id: existing.id } }, body: patch }),
        );
      } else {
        await unwrap(api.POST('/bills', { body: input }));
        track('bill_added', { category, source: prefill?.emiLoanType ? 'emi_calc' : 'manual' });
        if (prefill?.emiLoanType) track('emi_reminder_created', { loan_type: prefill.emiLoanType });
      }
      haptic('spendSaved');
      showToast(t('edit.saved'));
      router.back();
    } catch (e) {
      fail(e);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!existing) return;
    setConfirmDelete(false);
    setProblem(null);
    try {
      await unwrap(api.DELETE('/bills/{id}', { params: { path: { id: existing.id } } }));
      track('bill_deleted');
      showToast(t('edit.deleted'));
      router.back();
    } catch (e) {
      fail(e);
    }
  }

  return (
    <View style={styles.section}>
      <TextField
        ref={nameField}
        label={t('edit.name')}
        helper={t('edit.nameHelper')}
        value={name}
        onChangeText={setName}
        maxLength={40}
        error={
          submitted && errors.name
            ? t(errors.name === 'required' ? 'edit.nameRequired' : 'edit.nameLength')
            : undefined
        }
        testID="bill-name"
      />
      <AmountInput
        ref={amountField}
        label={t('edit.amount')}
        value={amount}
        onChange={setAmount}
        a11yLabel={(_, words) => t('edit.amountA11y', { amount: words })}
        error={
          submitted && errors.amount
            ? t(
                errors.amount === 'required'
                  ? 'edit.amountRequired'
                  : errors.amount === 'tooSmall'
                    ? 'edit.amountTooSmall'
                    : 'edit.amountTooLarge',
              )
            : null
        }
        testID="bill-amount"
      />
      <View style={styles.gap}>
        <Text variant="subhead">{t('edit.dueDay')}</Text>
        <ChipGroup<string>
          ref={dueDayField}
          label={t('edit.dueDay')}
          options={DAYS.map((d) => ({ value: d, label: d }))}
          value={dueDay === null ? null : String(dueDay)}
          onChange={(d) => setDueDay(+d)}
          testID="bill-due-day"
        />
        {submitted && errors.dueDay ? (
          <StatusText tone="error" variant="footnote" text={t('edit.dueDayRequired')} />
        ) : (
          <Text variant="footnote" color="text.3">
            {t('edit.dueDayHelper')}
          </Text>
        )}
      </View>
      <SwitchRow label={t('edit.repeat')} value={repeats} onChange={setRepeats} />
      <View style={styles.gap}>
        <Text variant="subhead">{t('edit.category')}</Text>
        <ChipGroup<BillCategory>
          label={t('edit.category')}
          options={billCategories().map((c) => ({
            value: c,
            label: ts(`categories.${c}`),
            icon: categoryIcons[c],
          }))}
          value={category}
          onChange={setCategory}
          testID="bill-category"
        />
      </View>
      {category === 'emis' ? (
        <Button
          variant="text"
          label={t('edit.emiCalculator')}
          onPress={() => router.push('/tools/emi')}
        />
      ) : null}
      <SwitchRow label={t('edit.remind')} value={remind} onChange={setRemind} />
      {problem ? <StatusText tone="error" text={problem} /> : null}
      <Button
        label={t('edit.save')}
        onPress={save}
        disabled={saving || !online}
        testID="bill-save"
      />
      {existing ? (
        <Button
          variant="text"
          label={t('edit.delete')}
          onPress={() => setConfirmDelete(true)}
          disabled={!online}
        />
      ) : null}
      {online ? null : <StatusText variant="footnote" color="text.3" text={t('needsInternet')} />}
      <ConfirmSheet
        destructive
        visible={online && confirmDelete}
        title={t('edit.deleteTitle')}
        body={t('edit.deleteBody')}
        cancelLabel={t('edit.deleteCancel')}
        confirmLabel={t('edit.deleteConfirm')}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={remove}
        testID="delete-bill"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  section: { gap: 16 },
  gap: { gap: 8 },
});
