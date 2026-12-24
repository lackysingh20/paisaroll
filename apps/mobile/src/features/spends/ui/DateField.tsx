/**
 * The entry date (PRD §6.8): a chip showing the chosen day ("Today"); tapping it lists every day
 * the entry can be saved on, newest first (current cycle, plus the one just closed for 7 days, CL
 * 63). Never the future.
 */
import type { LocalDate } from '@paisaroll/engine';
import { Button, ChipGroup, Text, BottomSheet } from '@paisaroll/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { SPENDS } from '../strings';
import { useDateLabels } from './labels';

export interface DateFieldProps {
  value: LocalDate;
  options: readonly LocalDate[];
  today: LocalDate;
  onChange: (d: LocalDate) => void;
}

export function DateField({ value, options, today, onChange }: DateFieldProps) {
  const { t } = useTranslation(SPENDS);
  const labels = useDateLabels();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.root}>
      <Text variant="subhead">{t('form.date')}</Text>
      <Button
        variant="secondary"
        label={labels.day(value, today)}
        accessibilityLabel={`${t('form.date')}, ${labels.spoken.day(value, today)}`}
        onPress={() => setOpen(true)}
        style={styles.chip}
        testID="entry-date"
      />
      <BottomSheet visible={open} onClose={() => setOpen(false)} testID="date-sheet">
        <Text variant="title2" accessibilityRole="header">
          {t('form.date')}
        </Text>
        <ChipGroup<LocalDate>
          label={t('form.date')}
          options={options.map((d) => ({
            value: d,
            label: labels.day(d, today),
            a11yLabel: labels.spoken.day(d, today),
          }))}
          value={value}
          onChange={(d) => {
            onChange(d);
            setOpen(false);
          }}
          testID="entry-date-option"
        />
        <Button variant="text" label={t('form.close')} onPress={() => setOpen(false)} />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  chip: { alignSelf: 'flex-start' },
});
