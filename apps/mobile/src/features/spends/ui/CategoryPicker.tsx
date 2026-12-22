/** Category chips: the user's 5 most-used first, then "More" for all 11 (PRD §6.8; CL 61). */
import type { CategoryId } from '@paisaroll/engine';
import { Button, ChipGroup, Text, categoryIcons } from '@paisaroll/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { SPENDS } from '../strings';

export interface CategoryPickerProps {
  top: readonly CategoryId[];
  more: readonly CategoryId[];
  value: CategoryId | null;
  onChange: (c: CategoryId) => void;
  error?: string | null;
  /** Heading and group name; "Category" when omitted. */
  label?: string;
}

export function CategoryPicker({ top, more, value, onChange, error, label }: CategoryPickerProps) {
  const { t } = useTranslation(SPENDS);
  const heading = label ?? t('form.category');
  // A chosen category from "More" keeps the full list open, so the selection stays visible.
  const [open, setOpen] = useState(value !== null && more.includes(value));
  const shown = open ? [...top, ...more] : top;
  return (
    <View style={styles.root}>
      <Text variant="subhead">{heading}</Text>
      <ChipGroup<CategoryId>
        label={heading}
        options={shown.map((c) => ({
          value: c,
          label: t(`categories.${c}`),
          icon: categoryIcons[c],
        }))}
        value={value}
        onChange={onChange}
        testID="category"
      />
      <Button
        variant="text"
        label={t(open ? 'form.fewer' : 'form.more')}
        onPress={() => setOpen((o) => !o)}
        accessibilityState={{ expanded: open }}
        style={styles.more}
      />
      {error ? (
        <Text variant="footnote" color="error" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  more: { alignSelf: 'flex-start' },
});
