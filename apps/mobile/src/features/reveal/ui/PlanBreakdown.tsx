/**
 * What P-Plan's and the reveal's Essentials and Investing bars open (PRD §4.6; interaction-pass
 * RE1): the quiz's buckets behind Essentials, and DIS-3 behind Investing.
 */
import { amountToWords, paise, type Paise } from '@paisaroll/engine';
import { AmountText, BottomSheet, Button, Disclaimer, Text } from '@paisaroll/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { FinancialAnswers } from '@/features/bridge/plan-data';
import { HOME } from '@/features/home/strings';
import { QUIZ } from '@/features/quiz/strings';

import type { PlanRow } from '../model/copy';
import { REVEAL } from '../strings';
import { PlanBars } from './PlanBars';

type EssentialsAnswers = Pick<FinancialAnswers, 'expenses' | 'insurance'>;

/** The five plan bars, with Essentials and Investing opening their sheets. */
export function PlanBreakdown({
  rows,
  wipe,
  answers,
}: {
  rows: PlanRow[];
  wipe: boolean;
  /** Null when the saved answers couldn't be read: Essentials then doesn't open. */
  answers: EssentialsAnswers | null;
}) {
  const { t } = useTranslation(HOME);
  const { t: tr } = useTranslation(REVEAL);
  const [sheet, setSheet] = useState<'essentials' | 'investing' | null>(null);
  return (
    <>
      <PlanBars
        rows={rows}
        wipe={wipe}
        actions={{
          essentials: answers
            ? { onPress: () => setSheet('essentials'), hint: t('plan.essentialsHint') }
            : undefined,
          investment: { onPress: () => setSheet('investing'), hint: t('plan.investingHint') },
        }}
      />
      <BottomSheet
        visible={sheet === 'essentials'}
        onClose={() => setSheet(null)}
        testID="plan-essentials-sheet"
      >
        {answers ? <EssentialsBreakdown answers={answers} /> : null}
        <Button variant="secondary" label={t('plan.close')} onPress={() => setSheet(null)} />
      </BottomSheet>
      <BottomSheet
        visible={sheet === 'investing'}
        onClose={() => setSheet(null)}
        testID="plan-investing-sheet"
      >
        <Text variant="title3" accessibilityRole="header">
          {t('plan.investingTitle')}
        </Text>
        <Disclaimer text={tr('disclaimers.investing')} />
        <Button variant="secondary" label={t('plan.close')} onPress={() => setSheet(null)} />
      </BottomSheet>
    </>
  );
}

export function AmountRow({
  label,
  amount,
  testID,
}: {
  label: string;
  amount: Paise;
  testID?: string;
}) {
  const { t } = useTranslation(HOME);
  return (
    <View
      accessible
      accessibilityLabel={t('plan.rowA11y', { label, amount: amountToWords(amount) })}
      style={styles.row}
      testID={testID}
    >
      <Text variant="body" style={styles.label}>
        {label}
      </Text>
      <AmountText paise={amount} variant="amountM" />
    </View>
  );
}

const BUCKETS = ['homeBills', 'dailyNeeds', 'family', 'emis'] as const;

function EssentialsBreakdown({ answers }: { answers: EssentialsAnswers }) {
  const { t } = useTranslation(HOME);
  const { t: tq } = useTranslation(QUIZ);
  const rows = [
    ...BUCKETS.map((k) => ({ key: k, label: tq(`step2.${k}.label`), answer: answers.expenses[k] })),
    { key: 'premium', label: t('plan.premium'), answer: answers.insurance.premium },
  ];
  return (
    <View style={styles.section}>
      <Text variant="title3" accessibilityRole="header">
        {t('plan.essentialsTitle')}
      </Text>
      {rows.map(({ key, label, answer }) =>
        answer.status === 'unknown' ? (
          <View key={key} accessible style={styles.row} testID={`plan-bucket-${key}`}>
            <Text variant="body" style={styles.label}>
              {label}
            </Text>
            <Text variant="body" color="text.2">
              {tq('notSure')}
            </Text>
          </View>
        ) : (
          <AmountRow
            key={key}
            label={label}
            amount={paise(answer.status === 'known' ? answer.value : 0)}
            testID={`plan-bucket-${key}`}
          />
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: 12,
    minHeight: 48,
    alignItems: 'center',
  },
  label: { flexShrink: 1 },
});
