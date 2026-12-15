/**
 * P-EMI (PRD §11; screens.md §9; Journeys p.5): loan type, amount and interest (slider + box), tenure
 * chips, a live result card, "This EMI is 11% of your salary" once the tracker is set up, Add as an
 * EMI reminder, and DIS-11 under the result. Works fully offline: the maths is the engine's. No
 * button leads to a loan or card offer (plan §3 H; CL 19).
 */
import {
  EMI_LOAN_TYPES,
  amountToWords,
  emiShareOfSalaryPercent,
  formatInr,
  paise,
} from '@paisaroll/engine';
import { AmountText, Button, Card, ChipGroup, Screen, Text } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { unwrap } from '@/core/api';
import { useOutbox } from '@/core/outbox';
import { track } from '@/core/telemetry/analytics';
import { nearestIndex } from '@/features/quiz/ui/nearestIndex';
import { Disclaimer } from '@/features/quiz/ui/Disclaimer';
import { memoryCache, useRemote } from '@/features/spends/data/remote';

import {
  LOAN_TYPES,
  amountBand,
  amountInRange,
  amountSteps,
  calculate,
  initialInputs,
  rateBand,
  rateInRange,
  rateSteps,
  tenureChoices,
  type EmiInputs,
  type LoanType,
} from './model/calculator';
import { EMI } from './strings';
import { SegmentedControl } from './ui/SegmentedControl';
import { SliderField } from './ui/SliderField';

/** PRD §11 rule 7: `emi_calculated` once the inputs have settled for 1 s. */
export const EMI_SETTLE_MS = 1_000;

const grouped = (p: number) => formatInr(paise(p)).replace('₹', '');
const percentText = (bps: number) => String(bps / 100);

const salaryCache = memoryCache<number | null>('salary');

/** The saved salary, for the share line; null when it's unknown. */
function useSalary() {
  return useRemote(
    'salary',
    (api) =>
      unwrap(api.GET('/profile/financial')).then((p) =>
        p.answers.salary.status === 'known' ? p.answers.salary.value : null,
      ),
    salaryCache,
  ).state;
}

export function EmiScreen() {
  const { t } = useTranslation(EMI);
  const outbox = useOutbox();
  const salary = useSalary();
  const [inputs, setInputs] = useState<EmiInputs>(() => initialInputs('home'));
  const [amountText, setAmountText] = useState(() => grouped(inputs.amountPaise));
  const [rateText, setRateText] = useState(() => percentText(inputs.rateBps));
  const preset = EMI_LOAN_TYPES[inputs.loanType];
  const amounts = useMemo(() => amountSteps(inputs.loanType), [inputs.loanType]);
  const rates = useMemo(() => rateSteps(inputs.loanType), [inputs.loanType]);
  const result = calculate(inputs);

  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(
      () =>
        track('emi_calculated', {
          loan_type: inputs.loanType,
          amount_band: amountBand(inputs.amountPaise),
          tenure_months: inputs.months,
          rate_band: rateBand(inputs.rateBps),
        }),
      EMI_SETTLE_MS,
    );
    return () => clearTimeout(timer);
  }, [inputs, result === null]); // eslint-disable-line react-hooks/exhaustive-deps

  function pickType(loanType: LoanType) {
    const next = initialInputs(loanType);
    setInputs(next);
    setAmountText(grouped(next.amountPaise));
    setRateText(percentText(next.rateBps));
  }
  function setAmount(amountPaise: number) {
    setInputs((i) => ({ ...i, amountPaise }));
  }
  function typeAmount(text: string) {
    const digits = text.replace(/\D/g, '').slice(0, 10);
    setAmountText(digits ? grouped(Number(digits) * 100) : '');
    setAmount(digits ? Number(digits) * 100 : 0);
  }
  function typeRate(text: string) {
    // Digits and one point, at most two decimals (owner, 2026-12-15).
    const match = /^(\d{0,2})(\.\d{0,2})?/.exec(text.replace(/[^\d.]/g, ''));
    const clean = match ? match[0] : '';
    setRateText(clean);
    const value = Number.parseFloat(clean);
    setInputs((i) => ({ ...i, rateBps: Number.isFinite(value) ? Math.round(value * 100) : 0 }));
  }

  const minAmount = formatInr(paise(preset.minAmount));
  const maxAmount = formatInr(paise(preset.maxAmount));
  const minRate = t('percent', { value: percentText(preset.minRateBps) });
  const maxRate = t('percent', { value: percentText(preset.maxRateBps) });
  const amountWords = amountToWords(paise(inputs.amountPaise));
  const rateWords = t('percentWords', { value: percentText(inputs.rateBps) });
  const tenureLabel = (m: number) =>
    inputs.loanType === 'home' ? t('years', { count: m / 12 }) : t('months', { count: m });

  const share =
    result && outbox?.snapshot('tracker') && salary.kind === 'ready' && salary.data
      ? emiShareOfSalaryPercent(result.emi, paise(salary.data))
      : null;

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t('title')}
        </Text>
        <Button variant="text" label={t('close')} onPress={() => router.back()} />
      </View>
      <View style={styles.body}>
        <SegmentedControl<LoanType>
          label={t('loanType')}
          options={LOAN_TYPES.map((v) => ({ value: v, label: t(`types.${v}`) }))}
          value={inputs.loanType}
          onChange={pickType}
        />
        <SliderField
          label={t('amount')}
          prefix="₹"
          text={amountText}
          onChangeText={typeAmount}
          keyboardType="number-pad"
          boxA11y={t('amountA11y', { label: t('amount'), amount: amountWords })}
          steps={amounts.length}
          index={nearestIndex(amounts, inputs.amountPaise)}
          onSlide={(i) => {
            setAmount(amounts[i]!);
            setAmountText(grouped(amounts[i]!));
          }}
          sliderA11y={t('sliderA11y', { label: t('amount') })}
          valueText={amountWords}
          minLabel={minAmount}
          maxLabel={maxAmount}
          rangeA11y={t('rangeA11y', {
            min: amountToWords(paise(preset.minAmount)),
            max: amountToWords(paise(preset.maxAmount)),
          })}
          error={
            amountInRange(inputs.loanType, inputs.amountPaise)
              ? null
              : t('amountError', { min: minAmount, max: maxAmount })
          }
          testID="emi-amount"
        />
        <SliderField
          label={t('rate')}
          suffix="%"
          text={rateText}
          onChangeText={typeRate}
          keyboardType="decimal-pad"
          boxA11y={t('amountA11y', { label: t('rate'), amount: rateWords })}
          steps={rates.length}
          index={nearestIndex(rates, inputs.rateBps)}
          onSlide={(i) => {
            setInputs((s) => ({ ...s, rateBps: rates[i]! }));
            setRateText(percentText(rates[i]!));
          }}
          sliderA11y={t('sliderA11y', { label: t('rate') })}
          valueText={rateWords}
          minLabel={minRate}
          maxLabel={maxRate}
          rangeA11y={t('rangeA11y', {
            min: t('percentWords', { value: percentText(preset.minRateBps) }),
            max: t('percentWords', { value: percentText(preset.maxRateBps) }),
          })}
          error={
            rateInRange(inputs.loanType, inputs.rateBps)
              ? null
              : t('rateError', { min: minRate, max: maxRate })
          }
          testID="emi-rate"
        />
        <View style={styles.group}>
          <Text variant="subhead">{t('tenure')}</Text>
          <ChipGroup<string>
            label={t('tenure')}
            options={tenureChoices(inputs.loanType).map((m) => ({
              value: String(m),
              label: tenureLabel(m),
            }))}
            value={String(inputs.months)}
            onChange={(v) => setInputs((s) => ({ ...s, months: Number(v) }))}
          />
        </View>
        <Card variant="hero" accessibilityLiveRegion="polite" testID="emi-result">
          {result ? (
            <View style={styles.group}>
              <Text variant="subhead" color="onDark.muted">
                {t('monthly')}
              </Text>
              <AmountText paise={result.emi} variant="amountXL" color="text.onInverse" />
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Text variant="footnote" color="onDark.muted">
                    {t('interest')}
                  </Text>
                  <AmountText paise={result.totalInterest} color="text.onInverse" />
                </View>
                <View style={styles.flex}>
                  <Text variant="footnote" color="onDark.muted">
                    {t('payable')}
                  </Text>
                  <AmountText paise={result.totalPayable} color="text.onInverse" />
                </View>
              </View>
            </View>
          ) : (
            <Text variant="body" color="text.onInverse">
              {t('noResult')}
            </Text>
          )}
        </Card>
        <Disclaimer text={t('disclaimer')} />
        {share !== null ? (
          <Card>
            <Text variant="body">{t('share', { percent: share })}</Text>
          </Card>
        ) : null}
        <Button
          variant="secondary"
          label={t('addReminder')}
          disabled={!result}
          onPress={() =>
            result &&
            router.push({
              pathname: '/bills/new',
              params: { category: 'emis', amount: String(result.emi), loan: inputs.loanType },
            })
          }
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  body: { gap: 24, paddingTop: 16, paddingBottom: 24 },
  group: { gap: 8 },
  row: { flexDirection: 'row', gap: 16 },
  flex: { flex: 1 },
});
