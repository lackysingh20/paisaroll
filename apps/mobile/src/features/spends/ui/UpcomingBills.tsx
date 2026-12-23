/**
 * P-Spends "Upcoming bills" (PRD §6.6 row 5): the next 3 unpaid bills due before the next salary
 * → P-Bills, in P-Bills' calm due words (R5). No bills: "Add rent, EMIs and bills to get
 * reminders" with Add a bill. Shows nothing while bills load or when none could be read.
 */
import { amountToWords, formatInr, paise, type LocalDate } from '@paisaroll/engine';
import { Button, Text, useTheme, useReflow, Pressable } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { dueStatus, upcomingBills, type Bill } from '@/features/bills/model/bills';
import { BILLS } from '@/features/bills/strings';
import { useBillLabels } from '@/features/bills/ui/labels';

import type { RemoteState } from '../data/remote';
import { SPENDS } from '../strings';

export function UpcomingBills({
  state,
  nextSalaryDate,
  today,
}: {
  state: RemoteState<Bill[]>;
  nextSalaryDate: string | null;
  today: LocalDate;
}) {
  const { t } = useTranslation(SPENDS);
  const { t: tb } = useTranslation(BILLS);
  const { colors } = useTheme();
  const labels = useBillLabels();
  const reflow = useReflow();
  if (state.kind !== 'ready') return null;
  const bills = upcomingBills(state.data, nextSalaryDate);
  return (
    <View style={styles.section} testID="upcoming-bills">
      <View style={[styles.header, reflow.row]}>
        <Text variant="title3" accessibilityRole="header" style={reflow.main}>
          {t('upcomingBills.title')}
        </Text>
        {state.data.length > 0 ? (
          <Button
            variant="text"
            label={t('upcomingBills.seeAll')}
            onPress={() => router.push('/bills')}
            testID="upcoming-bills-see-all"
          />
        ) : null}
      </View>
      {state.data.length === 0 ? (
        <>
          <Text variant="body" color="text.2">
            {t('upcomingBills.empty')}
          </Text>
          <Button
            variant="secondary"
            label={t('upcomingBills.add')}
            accessibilityLabel={
              state.offline ? `${t('upcomingBills.add')}, ${tb('needsInternet')}` : undefined
            }
            disabled={state.offline}
            onPress={() => router.push('/bills/new')}
            testID="upcoming-bills-add"
          />
        </>
      ) : bills.length === 0 ? (
        <Text variant="body" color="text.2">
          {t('upcomingBills.noneBeforeSalary')}
        </Text>
      ) : (
        bills.map((bill) => {
          const status = dueStatus(bill, today);
          return (
            <Pressable
              key={bill.id}
              accessibilityRole="button"
              accessibilityLabel={tb('rowA11y', {
                name: bill.name,
                amount: amountToWords(paise(bill.amountPaise)),
                due: labels.spokenDue(status, today),
                category: t(`categories.${bill.category}`),
              })}
              onPress={() => router.push('/bills')}
              style={({ pressed }) => [
                styles.row,
                reflow.row,
                {
                  borderBottomColor: colors['border.subtle'],
                  backgroundColor: pressed ? colors.tint : 'transparent',
                },
              ]}
              testID={`upcoming-bill-${bill.id}`}
            >
              <View style={reflow.main}>
                <Text variant="headline">{bill.name}</Text>
                <Text variant="subhead" color="text.2">
                  {labels.due(status, today)}
                </Text>
              </View>
              <Text variant="headline" style={styles.tabular}>
                {formatInr(paise(bill.amountPaise))}
              </Text>
            </Pressable>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tabular: { fontVariant: ['tabular-nums'] },
});
