/**
 * P-VoiceText (PRD §6.9): type several spends as one message; the rules parser on the phone reads
 * them (D7), every item can be checked and changed, then "Save N spends" saves them all to the
 * outbox. Typing only: the mic stays hidden until on-device speech is approved (Q15).
 */
import { amountToWords, paise, type CategoryId, CATEGORY_IDS } from '@paisaroll/engine';
import {
  ActionChip,
  AmountInput,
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
  StatusText,
  categoryIcons,
  IconTile,
  Icon,
  useAnnounce,
  Pressable,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { track } from '@/core/telemetry/analytics';
import { useTrackerSummary } from '@/features/spends/data/hooks';
import { useOutbox } from '@/core/outbox';
import { istToday, salaryDayOf } from '@/features/spends/model/dates';
import { entryAddedProps } from '@/features/spends/model/events';
import { amountError, NOTE_MAX } from '@/features/spends/model/form';
import {
  parseMessage,
  MAX_ITEMS_PER_MESSAGE,
  type ParsedMessage,
} from '@/features/spends/model/parse';
import { localSummary } from '@/features/spends/model/summary';
import { SPENDS } from '@/features/spends/strings';
import { TYPING_PAUSE_MS } from '@/features/spends/ui/LeftAfter';
import { useDateLabels } from '@/features/spends/ui/labels';

import { VOICE } from './strings';
import { useParserImprovement } from './useParserImprovement';

/** While the field is empty (interaction-pass.md VO1): a tap fills the field, and saves nothing. */
const EXAMPLES = ['one', 'several', 'hinglish'] as const;

/**
 * The rows: the spends read, then the parts with no amount yet (interaction-pass.md VO2), whose
 * amount is null until the user types one. A row keeps its edits while the words that made it stay
 * the same.
 */
const rowsOf = (parsed: ParsedMessage) => [
  ...parsed.items.map((item, i) => ({
    ...item,
    key: `${i}:${item.label}:${item.amountPaise}`,
    part: null,
  })),
  ...parsed.missing.map((item, i) => ({ ...item, key: `m${i}:${item.part}`, amountPaise: null })),
];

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
  const [amounts, setAmounts] = useState<Record<string, number | null>>({});
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [picking, setPicking] = useState<string | null>(null);
  const [notSaved, setNotSaved] = useState(false);
  const improvement = useParserImprovement();

  // Without the summary, dates are checked against a cycle starting on the 1st; the server checks again.
  const salaryDay = state.kind === 'ready' ? salaryDayOf(state.summary.cycle) : 1;
  const parsed = useMemo(() => parseMessage(text, { today, salaryDay }), [text, today, salaryDay]);
  const rows = rowsOf(parsed);
  const shown = rows
    .filter(({ key }) => !removed.has(key))
    .map((item) => ({
      ...item,
      amountPaise: item.amountPaise ?? amounts[item.key] ?? null,
      category: categories[item.key] ?? item.category,
      checkCategory: !categories[item.key] && item.checkCategory,
      /** The user picked a category other than the one the parser read. */
      corrected: categories[item.key] !== undefined && categories[item.key] !== item.category,
    }));
  const items = shown.flatMap((i) =>
    i.amountPaise !== null && amountError(i.amountPaise) === null
      ? [{ ...i, amountPaise: i.amountPaise }]
      : [],
  );
  const blocked = items.length < shown.length || items.some((i) => !i.dateOk);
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
    setNotSaved(false);
    let entries;
    try {
      entries = outbox.createEntries(
        items.map((i) => ({
          type: 'expense',
          amountPaise: i.amountPaise,
          category: i.category,
          entryDate: i.entryDate,
          source: 'text',
          ...(i.label ? { note: i.label.slice(0, NOTE_MAX) } : {}),
        })),
      );
    } catch {
      setNotSaved(true); // the phone's storage is full: none was saved
      haptic('error');
      return;
    }
    for (const entry of entries) track('entry_added', entryAddedProps(entry, { today, offline }));
    const changed = items.filter((i) => i.corrected);
    track('parse_saved', {
      items_n: items.length,
      items_category_changed: changed.length,
      items_removed: rows.length - items.length,
    });
    improvement.share(changed.map((i) => ({ label: i.label, category: i.category })));
    haptic('spendSaved');
    showToast(t('saved', { count: items.length }));
    router.back();
  }

  const pickingItem = shown.find((i) => i.key === picking);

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
      {parsed.overLimit ? (
        <Text variant="footnote" color="text.2">
          {t('overLimit', { count: MAX_ITEMS_PER_MESSAGE })}
        </Text>
      ) : null}
      {shown.length > 0 ? (
        <View style={styles.list}>
          <Text variant="title3" accessibilityRole="header">
            {t('understood')}
          </Text>
          {shown.map((item, index) => {
            const label = item.label || ts(`categories.${item.category}`);
            const category = ts(`categories.${item.category}`);
            const day = labels.day(item.entryDate, today);
            const spokenDay = labels.spoken.day(item.entryDate, today);
            const problem = item.part === null ? null : amountError(item.amountPaise);
            const message =
              problem === null
                ? null
                : problem === 'required'
                  ? t('noAmount')
                  : ts(problem === 'tooSmall' ? 'form.amountTooSmall' : 'form.amountTooLarge');
            return (
              <View
                key={item.key}
                style={[styles.item, { borderBottomColor: colors['border.subtle'] }]}
                testID={`item-${item.key}`}
              >
                <IconTile name={categoryIcons[item.category]} />
                <View
                  accessible
                  accessibilityLabel={
                    item.part === null && item.amountPaise !== null
                      ? t('item', {
                          label,
                          category,
                          amount: amountToWords(paise(item.amountPaise)),
                          day: spokenDay,
                        })
                      : t('itemNoAmount', { label, category, day: spokenDay })
                  }
                  style={styles.itemText}
                >
                  <Text variant="headline">{label}</Text>
                  <Text variant="subhead" color="text.2">
                    {day}
                  </Text>
                </View>
                {item.part === null && item.amountPaise !== null ? (
                  <AmountText
                    paise={paise(item.amountPaise)}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  />
                ) : (
                  <View style={styles.amount}>
                    <AmountInput
                      compact
                      label={t('addAmount', { label })}
                      value={item.amountPaise}
                      onChange={(p) => setAmounts({ ...amounts, [item.key]: p })}
                      a11yLabel={(_, words) => t('amountFor', { label, amount: words })}
                      error={message}
                      testID={`item-${index + 1}-amount`}
                    />
                  </View>
                )}
                <Button
                  variant="secondary"
                  label={item.checkCategory ? `${category} · ${t('checkCategory')}` : category}
                  accessibilityLabel={t('changeCategory', { label })}
                  accessibilityValue={{ text: category }}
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
                {message ? <LineError text={message} testID={`item-${index + 1}-problem`} /> : null}
                {!item.dateOk ? <LineError text={t('tooOld')} /> : null}
              </View>
            );
          })}
          {left !== null ? (
            <View style={styles.left} testID="voice-left">
              <Text variant="subhead" color="text.2">
                {t('leftAfter')}
              </Text>
              <AmountText paise={paise(Math.max(left, 0))} variant="amountM" />
            </View>
          ) : null}
        </View>
      ) : text.trim() && parsed.unparsed.length === 0 ? (
        <LineError text={t('nothing')} />
      ) : null}
      {blocked && items.length > 0 ? (
        <Text variant="footnote" color="text.2">
          {t('fixFirst')}
        </Text>
      ) : null}
      {notSaved ? <StatusText tone="error" text={ts('form.notSaved')} /> : null}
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
              const parsedAs = rows.find((r) => r.key === pickingItem.key);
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

/** What is wrong with a line, read out once typing pauses, not at every key (as `LeftAfter`). */
function LineError({ text, testID }: { text: string; testID?: string }) {
  const [settled, setSettled] = useState<string | null>(null);
  useEffect(() => {
    const pause = setTimeout(() => setSettled(text), TYPING_PAUSE_MS);
    return () => clearTimeout(pause);
  }, [text]);
  useAnnounce(settled);
  return (
    <View style={styles.error}>
      <Icon name="error" size={16} color="error" />
      <Text
        variant="footnote"
        color="error"
        accessibilityLiveRegion="polite"
        style={styles.flex}
        testID={testID}
      >
        {text}
      </Text>
    </View>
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
  amount: { width: 136 },
  remove: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  error: { width: '100%', flexDirection: 'row', gap: 4 },
  left: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
});
