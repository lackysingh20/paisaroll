/**
 * P-StmtPattern (PRD §6.14; screens.md §5; Journeys p.14): average monthly spend; 6 monthly bars with
 * the highest highlighted and part months labelled; Where it goes (top 4 with ₹ and %); Your usual
 * spend, shown as a pattern and not a budget (Q6, owner 2026-12-15); We found (salary and day,
 * bills and EMIs); the balance-mismatch warning; and Use this to set up my tracker.
 */
import { amountToWords, formatInr, formatInrCompact, paise } from '@paisaroll/engine';
import {
  AmountText,
  Button,
  Card,
  Screen,
  Text,
  categoryIcons,
  IconTile,
  type IconName,
  useReflow,
} from '@paisaroll/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { SPENDS } from '@/features/spends/strings';

import { previewOf } from './data/preview';
import { STATEMENTS } from './strings';
import { BarChart } from './ui/BarChart';

type MonthKey = `m${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;

export function StmtPatternScreen() {
  const { t } = useTranslation(STATEMENTS);
  const { t: ts } = useTranslation(SPENDS);
  const { id } = useLocalSearchParams<{ id: string }>();
  const preview = previewOf(id);
  const month = (m: string) => ts(`date.months.${`m${+m.slice(5, 7)}` as MonthKey}`);
  const fullMonth = (m: string) => ts(`date.monthsFull.${`m${+m.slice(5, 7)}` as MonthKey}`);
  const inr = (p: number) => formatInr(paise(p));

  const header = (
    <View style={styles.header}>
      <Text variant="title2" accessibilityRole="header" style={styles.flex}>
        {t('pattern.title')}
      </Text>
      <Button variant="text" label={t('close')} onPress={() => router.back()} />
    </View>
  );

  if (!preview) {
    return (
      <Screen edges={['top', 'left', 'right', 'bottom']}>
        {header}
        <View style={styles.body}>
          <Text variant="body">{t('gone')}</Text>
          <Button label={t('upload.title')} onPress={() => router.replace('/statement/upload')} />
        </View>
      </Screen>
    );
  }

  const { pattern, found, warnings } = preview;
  const totals = pattern.monthlyTotals;
  const top = totals.reduce((a, b) => (b.spentPaise > a.spentPaise ? b : a), totals[0]!);

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      {header}
      <View style={styles.body}>
        {warnings.includes('balance_mismatch') ? (
          <Card variant="outlined">
            <Text variant="body">{t('pattern.mismatch')}</Text>
          </Card>
        ) : null}
        {warnings.includes('trimmed_to_6_months') ? (
          <Text variant="footnote" color="text.2">
            {t('pattern.trimmed')}
          </Text>
        ) : null}
        <View style={styles.group}>
          <Text variant="subhead" color="text.2">
            {t('pattern.average')}
          </Text>
          <AmountText paise={paise(pattern.averageMonthlySpendPaise)} variant="amountL" />
        </View>
        {totals.length > 0 ? (
          <BarChart
            title={t('pattern.months')}
            summary={t('pattern.summary', {
              month: month(top.month),
              amount: inr(top.spentPaise),
            })}
            summaryA11y={t('pattern.summary', {
              month: fullMonth(top.month),
              amount: amountToWords(paise(top.spentPaise)),
            })}
            highestWord={t('pattern.highest')}
            bars={totals.map((m) => ({
              label: month(m.month),
              value: m.spentPaise,
              valueText: formatInrCompact(paise(m.spentPaise)),
              note: m.partial ? t('pattern.partial') : undefined,
              a11y: m.partial
                ? t('pattern.partialA11y', {
                    month: fullMonth(m.month),
                    amount: amountToWords(paise(m.spentPaise)),
                  })
                : t('pattern.barA11y', {
                    month: fullMonth(m.month),
                    amount: amountToWords(paise(m.spentPaise)),
                  }),
            }))}
            testID="pattern-bars"
          />
        ) : null}
        <Section title={t('pattern.whereItGoes')}>
          {pattern.topCategories.map((c) => (
            <Row
              key={c.category}
              icon={categoryIcons[c.category]}
              title={ts(`categories.${c.category}`)}
              trailing={`${inr(c.amountPaise)} · ${c.percent}%`}
              a11y={`${ts(`categories.${c.category}`)}, ${amountToWords(paise(c.amountPaise))}, ${c.percent}%`}
            />
          ))}
        </Section>
        <Section title={t('pattern.usual')} helper={t('pattern.usualHelper')}>
          {pattern.usualByCategory.map((c) => (
            <Row
              key={c.category}
              icon={categoryIcons[c.category]}
              title={ts(`categories.${c.category}`)}
              trailing={inr(c.amountPaise)}
              a11y={`${ts(`categories.${c.category}`)}, ${amountToWords(paise(c.amountPaise))}`}
            />
          ))}
        </Section>
        <Section title={t('pattern.found')}>
          <Row
            title={t('pattern.salary')}
            trailing={
              found.salary
                ? t('pattern.salaryDay', {
                    amount: inr(found.salary.amountPaise),
                    day: found.salary.dayOfMonth,
                  })
                : t('pattern.noSalary')
            }
            a11y={
              found.salary
                ? `${t('pattern.salary')}, ${t('pattern.salaryDay', {
                    amount: amountToWords(paise(found.salary.amountPaise)),
                    day: found.salary.dayOfMonth,
                  })}`
                : undefined
            }
          />
          <Text variant="subhead" color="text.2">
            {t('pattern.billsFound')}
          </Text>
          {found.bills.length === 0 ? (
            <Text variant="body" color="text.2">
              {t('pattern.noBills')}
            </Text>
          ) : (
            found.bills.map((b) => (
              <Row
                key={b.key}
                title={b.name}
                trailing={t('pattern.billDay', { amount: inr(b.amountPaise), day: b.dayOfMonth })}
                a11y={`${b.name}, ${t('pattern.billDay', {
                  amount: amountToWords(paise(b.amountPaise)),
                  day: b.dayOfMonth,
                })}`}
              />
            ))
          )}
        </Section>
        <Button
          label={t('pattern.use')}
          testID="pattern-use"
          onPress={() =>
            router.push({ pathname: '/statement/[id]/review', params: { id: preview.statementId } })
          }
        />
      </View>
    </Screen>
  );
}

function Section(props: { title: string; helper?: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <Text variant="title3" accessibilityRole="header">
        {props.title}
      </Text>
      {props.helper ? (
        <Text variant="footnote" color="text.3">
          {props.helper}
        </Text>
      ) : null}
      {props.children}
    </View>
  );
}

/** ListRow, plain variant (components.md §11): one element for screen readers. */
function Row(props: { icon?: IconName; title: string; trailing: string; a11y?: string }) {
  const reflow = useReflow();
  return (
    <View
      style={[styles.row, reflow.row]}
      accessible
      accessibilityLabel={props.a11y ?? `${props.title}, ${props.trailing}`}
    >
      {props.icon ? <IconTile name={props.icon} /> : null}
      <Text variant="headline" style={reflow.main}>
        {props.title}
      </Text>
      <Text variant="body" color="text.2">
        {props.trailing}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  body: { gap: 24, paddingTop: 16, paddingBottom: 24 },
  group: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  flex: { flex: 1 },
});
