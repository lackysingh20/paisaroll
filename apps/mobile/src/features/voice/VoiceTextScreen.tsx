/**
 * P-VoiceText (PRD §6.9): type several spends as one message; the rules parser on the phone reads
 * them (D7), every item can be checked and changed, then "Save N spends" saves them all to the
 * outbox. Typing only: the mic stays hidden until on-device speech is approved (Q15).
 */
import { amountToWords, paise, type CategoryId, CATEGORY_IDS } from '@paisaroll/engine';
import {
  AmountText,
  Button,
  ChipGroup,
  Screen,
  Text,
  TextField,
  haptic,
  useTheme,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/features/reveal/ui/BottomSheet';
import { useTrackerSummary } from '@/features/spends/data/hooks';
import { useOutbox } from '@/core/outbox';
import { istToday, salaryDayOf } from '@/features/spends/model/dates';
import { NOTE_MAX } from '@/features/spends/model/form';
import { parseMessage, MAX_ITEMS_PER_MESSAGE, type DraftItem } from '@/features/spends/model/parse';
import { localSummary } from '@/features/spends/model/summary';
import { SPENDS } from '@/features/spends/strings';
import { showToast } from '@/features/spends/ui/Toast';
import { useDateLabels } from '@/features/spends/ui/labels';

import { VOICE } from './strings';

/** An item keeps its edits while the words that made it stay the same. */
const keyOf = (item: DraftItem, i: number) => `${i}:${item.label}:${item.amountPaise}`;

export function VoiceTextScreen({
  initialText = '',
  now = Date.now,
}: {
  initialText?: string;
  now?: () => number;
}) {
  const { t } = useTranslation(VOICE);
  const { t: ts } = useTranslation(SPENDS);
  const { colors } = useTheme();
  const labels = useDateLabels();
  const outbox = useOutbox();
  const { state } = useTrackerSummary(outbox);
  const today = istToday(now());
  const [text, setText] = useState(initialText);
  const [categories, setCategories] = useState<Record<string, CategoryId>>({});
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [picking, setPicking] = useState<string | null>(null);

  // Without the summary, dates are checked against a cycle starting on the 1st; the server checks again.
  const salaryDay = state.kind === 'ready' ? salaryDayOf(state.summary.cycle) : 1;
  const parsed = useMemo(() => parseMessage(text, { today, salaryDay }), [text, today, salaryDay]);
  const items = parsed.items
    .map((item, i) => ({ item, key: keyOf(item, i) }))
    .filter(({ key }) => !removed.has(key))
    .map(({ item, key }) => ({
      ...item,
      key,
      category: categories[key] ?? item.category,
      checkCategory: !categories[key] && item.checkCategory,
    }));
  const blocked = parsed.unparsed.length > 0 || items.some((i) => !i.dateOk);
  const total = items.reduce((sum, i) => sum + i.amountPaise, 0);

  const left =
    state.kind === 'ready'
      ? localSummary(
          state.summary,
          outbox?.listEntries({ from: state.summary.cycle.start, to: today }) ?? [],
          today,
        ).leftPaise - total
      : null;

  function save() {
    if (!outbox || blocked || items.length === 0) {
      haptic('error');
      return;
    }
    for (const i of items)
      outbox.createEntry({
        type: 'expense',
        amountPaise: i.amountPaise,
        category: i.category,
        entryDate: i.entryDate,
        source: 'text',
        ...(i.label ? { note: i.label.slice(0, NOTE_MAX) } : {}),
      });
    haptic('spendSaved');
    showToast(t('saved', { count: items.length }));
    router.back();
  }

  const pickingItem = items.find((i) => i.key === picking);

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t('title')}
        </Text>
        <Button variant="text" label={t('close')} onPress={() => router.back()} />
      </View>
      <TextField
        label={t('field')}
        helper={t('helper')}
        value={text}
        onChangeText={(next) => {
          setText(next);
          setRemoved(new Set());
        }}
        multiline
        autoFocus={!initialText}
        testID="voice-text"
      />
      {parsed.unparsed.map((part, i) => (
        <Text key={`u${i}`} variant="footnote" color="error" accessibilityLiveRegion="polite">
          {t('noAmount', { part })}
        </Text>
      ))}
      {parsed.overLimit ? (
        <Text variant="footnote" color="text.2">
          {t('overLimit', { count: MAX_ITEMS_PER_MESSAGE })}
        </Text>
      ) : null}
      {items.length > 0 ? (
        <View style={styles.list}>
          <Text variant="title3" accessibilityRole="header">
            {t('understood')}
          </Text>
          {items.map((item, index) => {
            const label = item.label || ts(`categories.${item.category}`);
            const category = ts(`categories.${item.category}`);
            return (
              <View
                key={item.key}
                style={[styles.item, { borderBottomColor: colors['border.subtle'] }]}
                testID={`item-${item.key}`}
              >
                <View
                  accessible
                  accessibilityLabel={t('item', {
                    label,
                    category,
                    amount: amountToWords(paise(item.amountPaise)),
                    day: labels.day(item.entryDate, today),
                  })}
                  style={styles.itemText}
                >
                  <Text variant="headline">{label}</Text>
                  <Text variant="subhead" color="text.2">
                    {labels.day(item.entryDate, today)}
                  </Text>
                </View>
                <AmountText
                  paise={paise(item.amountPaise)}
                  importantForAccessibility="no-hide-descendants"
                />
                <Button
                  variant="secondary"
                  label={item.checkCategory ? `${category} · ${t('checkCategory')}` : category}
                  accessibilityLabel={t('changeCategory', { label })}
                  onPress={() => setPicking(item.key)}
                  testID={`item-${index + 1}-category`}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('remove', { label })}
                  onPress={() => setRemoved(new Set(removed).add(item.key))}
                  hitSlop={8}
                  style={styles.remove}
                >
                  <Text variant="headline" color="text.2">
                    ×
                  </Text>
                </Pressable>
                {!item.dateOk ? (
                  <Text variant="footnote" color="error" style={styles.full}>
                    {t('tooOld')}
                  </Text>
                ) : null}
              </View>
            );
          })}
          {left !== null ? (
            <View style={styles.left}>
              <Text variant="subhead" color="text.2">
                {t('leftAfter')}
              </Text>
              <AmountText paise={paise(Math.max(left, 0))} variant="amountM" />
            </View>
          ) : null}
        </View>
      ) : text.trim() && parsed.unparsed.length === 0 ? (
        <Text variant="footnote" color="error">
          {t('nothing')}
        </Text>
      ) : null}
      {blocked && items.length > 0 ? (
        <Text variant="footnote" color="text.2">
          {t('fixFirst')}
        </Text>
      ) : null}
      <Button
        label={t('save', { count: items.length })}
        onPress={save}
        disabled={items.length === 0 || blocked}
        testID="voice-save"
      />
      <BottomSheet
        visible={pickingItem !== undefined}
        onClose={() => setPicking(null)}
        testID="category-sheet"
      >
        <Text variant="title2" accessibilityRole="header">
          {t('categoryTitle')}
        </Text>
        {pickingItem ? (
          <ChipGroup<CategoryId>
            label={t('categoryTitle')}
            options={CATEGORY_IDS.map((c) => ({ value: c, label: ts(`categories.${c}`) }))}
            value={pickingItem.category}
            testID="category"
            onChange={(c) => {
              setCategories({ ...categories, [pickingItem.key]: c });
              setPicking(null);
            }}
          />
        ) : null}
        <Button variant="text" label={t('close')} onPress={() => setPicking(null)} />
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  list: { gap: 4 },
  item: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  itemText: { flex: 1, minWidth: 120 },
  remove: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  full: { width: '100%' },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
});
