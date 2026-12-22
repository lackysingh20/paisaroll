/**
 * P-VoiceText (PRD §6.9): type several spends as one message; the rules parser on the phone reads
 * them (D7), every item can be checked and changed, then "Save N spends" saves them all to the
 * outbox. Typing only: the mic stays hidden until on-device speech is approved (Q15).
 */
import { amountToWords, paise, type CategoryId, CATEGORY_IDS } from '@paisaroll/engine';
import {
  ActionChip,
  AmountText,
  Button,
  ChipGroup,
  Screen,
  Text,
  TextField,
  haptic,
  useTheme,
  BottomSheet,
  showToast,
  categoryIcons,
  IconTile,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { track } from '@/core/telemetry/analytics';
import { useTrackerSummary } from '@/features/spends/data/hooks';
import { useOutbox } from '@/core/outbox';
import { istToday, salaryDayOf } from '@/features/spends/model/dates';
import { entryAddedProps } from '@/features/spends/model/events';
import { NOTE_MAX } from '@/features/spends/model/form';
import { parseMessage, MAX_ITEMS_PER_MESSAGE, type DraftItem } from '@/features/spends/model/parse';
import { localSummary } from '@/features/spends/model/summary';
import { SPENDS } from '@/features/spends/strings';
import { useDateLabels } from '@/features/spends/ui/labels';

import { VOICE } from './strings';
import { useParserImprovement } from './useParserImprovement';

/** While the field is empty (interaction-pass.md VO1): a tap fills the field, and saves nothing. */
const EXAMPLES = ['one', 'several', 'hinglish'] as const;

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
  const improvement = useParserImprovement();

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
      /** The user picked a category other than the one the parser read. */
      corrected: categories[key] !== undefined && categories[key] !== item.category,
    }));
  const blocked = parsed.unparsed.length > 0 || items.some((i) => !i.dateOk);
  const total = items.reduce((sum, i) => sum + i.amountPaise, 0);

  // text_parsed: once per visit, for the last result shown, when the screen is left (events.md
  // §4.4; PROPOSED: typing parses on every key, so one event per visit, not per key).
  const lastParse = useRef<{ items_parsed: number; items_unparsed: number } | null>(null);
  const reported = useRef(false);
  const itemsParsed = parsed.items.length;
  const itemsUnparsed = parsed.unparsed.length;
  useEffect(() => {
    lastParse.current =
      itemsParsed + itemsUnparsed > 0
        ? { items_parsed: itemsParsed, items_unparsed: itemsUnparsed }
        : null;
  }, [itemsParsed, itemsUnparsed]);
  const reportParse = useCallback(() => {
    if (reported.current || !lastParse.current) return;
    reported.current = true;
    track('text_parsed', { input: 'text', ...lastParse.current });
  }, []);
  useEffect(() => reportParse, [reportParse]);

  const left =
    state.kind === 'ready'
      ? localSummary(
          state.summary,
          outbox?.listEntries({ from: state.summary.cycle.start, to: today }) ?? [],
          today,
        ).leftPaise - total
      : null;

  function changeText(next: string) {
    setText(next);
    setRemoved(new Set());
  }

  function save() {
    if (!outbox || blocked || items.length === 0) {
      haptic('error');
      return;
    }
    reportParse();
    const offline = state.kind === 'offline' || (state.kind === 'ready' && state.offline);
    for (const i of items) {
      const entry = outbox.createEntry({
        type: 'expense',
        amountPaise: i.amountPaise,
        category: i.category,
        entryDate: i.entryDate,
        source: 'text',
        ...(i.label ? { note: i.label.slice(0, NOTE_MAX) } : {}),
      });
      track('entry_added', entryAddedProps(entry, { today, offline }));
    }
    const changed = items.filter((i) => i.corrected);
    track('parse_saved', {
      items_n: items.length,
      items_category_changed: changed.length,
      items_removed: parsed.items.length - items.length,
    });
    improvement.share(changed.map((i) => ({ label: i.label, category: i.category })));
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
        <Button
          variant="text"
          label={t('close')}
          onPress={() => {
            reportParse();
            router.back();
          }}
        />
      </View>
      <TextField
        label={t('field')}
        value={text}
        onChangeText={changeText}
        multiline
        autoFocus={!initialText}
        testID="voice-text"
      />
      {text.trim() === '' ? (
        <View style={styles.examples}>
          <Text variant="subhead" color="text.2">
            {t('tryOne')}
          </Text>
          <View style={styles.chips}>
            {EXAMPLES.map((key) => (
              <ActionChip
                key={key}
                label={t(`examples.${key}`)}
                onPress={() => changeText(t(`examples.${key}`))}
                testID={`voice-example-${key}`}
              />
            ))}
          </View>
        </View>
      ) : null}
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
                <IconTile name={categoryIcons[item.category]} />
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
            options={CATEGORY_IDS.map((c) => ({
              value: c,
              label: ts(`categories.${c}`),
              icon: categoryIcons[c],
            }))}
            value={pickingItem.category}
            testID="category"
            onChange={(c) => {
              setCategories({ ...categories, [pickingItem.key]: c });
              setPicking(null);
              const parsedAs = parsed.items.find((p, i) => keyOf(p, i) === pickingItem.key);
              if (parsedAs && c !== parsedAs.category) improvement.corrected(pickingItem.label);
            }}
          />
        ) : null}
        <Button variant="text" label={t('close')} onPress={() => setPicking(null)} />
      </BottomSheet>
      <BottomSheet
        visible={improvement.prompt !== null}
        onClose={improvement.decline}
        testID="parser-prompt"
      >
        <Text variant="title2" accessibilityRole="header">
          {t('improve.title')}
        </Text>
        <Text variant="body">{t('improve.body', { text: improvement.prompt ?? '' })}</Text>
        <Button
          label={t('improve.allow')}
          onPress={() => void improvement.allow()}
          disabled={improvement.busy}
          testID="parser-prompt-allow"
        />
        <Button
          variant="text"
          label={t('improve.decline')}
          onPress={improvement.decline}
          testID="parser-prompt-decline"
        />
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  examples: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
