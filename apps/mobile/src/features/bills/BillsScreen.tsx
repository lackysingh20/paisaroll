/**
 * P-Bills (PRD §6.16): unpaid bills first by due date, in calm words (no "overdue" alarm, R5);
 * Mark paid (adds a spend in the bill's category; the amount can be changed first) and Skip this
 * month; paid bills in "Paid this cycle". Changes need internet. A bill named "card" or "credit"
 * first asks whether its spends were added one by one (categories §8.5; conflict-log 107 C11).
 */
import {
  amountToWords,
  formatInr,
  paise,
  type CategoryId,
  type LocalDate,
} from '@paisaroll/engine';
import {
  Loaded,
  AnimatedRows,
  Button,
  ChipGroup,
  EmptyState,
  Screen,
  SkeletonBlock,
  Text,
  haptic,
  useTheme,
  BottomSheet,
  AmountInput,
  showToast,
  categoryIcons,
  IconTile,
  StatusText,
  useReflow,
  Pressable,
  type FieldRef,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt } from '@/features/art/sources';
import { ApiError, unwrap } from '@/core/api';
import { useOnline } from '@/core/network/useOnline';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry/analytics';
import { errorShownOf, useErrorShown, type ErrorShown } from '@/core/telemetry/screens';
import { errorCode, newIdempotencyKey } from '@/features/spends/data/remote';
import { istToday } from '@/features/spends/model/dates';
import { amountError, topCategories } from '@/features/spends/model/form';
import { SPENDS } from '@/features/spends/strings';
import { CategoryPicker } from '@/features/spends/ui/CategoryPicker';
import { MoreRows } from '@/features/spends/ui/MoreRows';

import { remoteErrorShown } from '@/features/goals/data/goals';

import { useBillPages, useQuizPaysEmis } from './data/bills';
import { dueStatus, sortBills, type Bill } from './model/bills';
import { BILLS } from './strings';
import { useBillLabels } from './ui/labels';

export function BillsScreen({ now = Date.now }: { now?: () => number }) {
  const { t } = useTranslation(BILLS);
  const { api } = useSession();
  const { state, refresh, update, complete, more, loadMore, nearEnd } = useBillPages();
  const paysEmis = useQuizPaysEmis();
  useErrorShown(remoteErrorShown(state));
  const [paying, setPaying] = useState<Bill | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(problem ? failure : null);
  const today = istToday(now());
  const bills = state.kind === 'ready' ? state.data : [];
  const offline = state.kind === 'ready' && state.offline;

  function replace(updated: Bill) {
    update((rows) => rows.map((b) => (b.id === updated.id ? updated : b)));
  }
  function fail(e: unknown) {
    setFailure(errorShownOf(e));
    setProblem(
      errorCode(e) === 'network'
        ? t('offlineAction')
        : e instanceof ApiError && e.message
          ? e.message
          : t('error'),
    );
    haptic('error');
  }
  async function skip(bill: Bill) {
    setProblem(null);
    try {
      replace(await unwrap(api.POST('/bills/{id}/skip', { params: { path: { id: bill.id } } })));
      track('bill_skipped');
      showToast(t('skipped'));
    } catch (e) {
      fail(e);
    }
  }

  const { unpaid, settled } = sortBills(bills);
  return (
    <View style={styles.fill}>
      <Screen edges={['top', 'left', 'right', 'bottom']} onNearEnd={nearEnd}>
        <View style={styles.header}>
          <Text
            variant="title2"
            accessibilityRole="header"
            style={styles.flex}
            testID="bills-title"
          >
            {t('title')}
          </Text>
          <Button
            variant="text"
            label={t('close')}
            onPress={() => router.back()}
            testID="bills-close"
          />
        </View>
        <Loaded skeleton={state.kind === 'loading' ? <SkeletonBlock height={160} /> : null}>
          {state.kind === 'offline' || state.kind === 'error' ? (
            <View style={styles.section}>
              <ArtObject source={state.kind === 'offline' ? emptyArt.offline : emptyArt.error} />
              <StatusText text={t(state.kind === 'offline' ? 'offlineNoCopy' : 'error')} />
              <Button variant="secondary" label={t('retry')} onPress={refresh} />
            </View>
          ) : null}
          {complete && paysEmis && !bills.some((b) => b.category === 'emis') ? (
            <Text variant="body" color="text.2" testID="bills-emi-prompt">
              {t('emiPrompt')}
            </Text>
          ) : null}
          {state.kind === 'ready' && bills.length === 0 && !offline ? (
            <EmptyState
              icon="event"
              art={emptyArt.bills}
              title={t('emptyTitle')}
              body={t('emptyBody')}
              action={{
                label: t('add'),
                onPress: () => router.push('/bills/new'),
                testID: 'bills-add',
              }}
            />
          ) : null}
          {state.kind === 'ready' && (bills.length > 0 || offline) ? (
            <View style={styles.section}>
              {offline ? <StatusText color="text.2" text={t('offlineList')} /> : null}
              {problem ? <StatusText tone="error" text={problem} /> : null}
              <AnimatedRows gap={12}>
                {unpaid.map((b) => (
                  <BillRow
                    key={b.id}
                    bill={b}
                    today={today}
                    offline={offline}
                    onMarkPaid={() => {
                      setProblem(null);
                      setPaying(b);
                    }}
                    onSkip={() => skip(b)}
                  />
                ))}
              </AnimatedRows>
              <Button
                variant="secondary"
                label={t('add')}
                disabled={offline}
                onPress={() => router.push('/bills/new')}
                testID="bills-add"
              />
              {offline ? (
                <StatusText variant="footnote" color="text.3" text={t('needsInternet')} />
              ) : null}
              {settled.length > 0 ? (
                <>
                  <Text variant="title3" accessibilityRole="header">
                    {t('paidGroup')}
                  </Text>
                  <AnimatedRows gap={12}>
                    {settled.map((b) => (
                      <BillRow key={b.id} bill={b} today={today} offline={offline} />
                    ))}
                  </AnimatedRows>
                </>
              ) : null}
            </View>
          ) : null}
        </Loaded>
        <MoreRows
          more={more}
          loadMore={loadMore}
          words={{ offline: t('offlineNoCopy'), error: t('error'), retry: t('retry') }}
          testID="bills-more"
        />
      </Screen>
      <MarkPaidSheet
        bill={paying}
        onClose={() => setPaying(null)}
        onPaid={(updated) => {
          setPaying(null);
          replace(updated);
          showToast(t('marked'));
        }}
      />
    </View>
  );
}

function BillRow({
  bill,
  today,
  offline,
  onMarkPaid,
  onSkip,
}: {
  bill: Bill;
  today: LocalDate;
  offline: boolean;
  onMarkPaid?: () => void;
  onSkip?: () => void;
}) {
  const { t } = useTranslation(BILLS);
  const { t: ts } = useTranslation(SPENDS);
  const { colors } = useTheme();
  const labels = useBillLabels();
  const reflow = useReflow();
  const status = dueStatus(bill, today);
  const category = ts(`categories.${bill.category}`);
  return (
    <View style={[styles.rowWrap, { borderBottomColor: colors['border.subtle'] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('rowA11y', {
          name: bill.name,
          amount: amountToWords(paise(bill.amountPaise)),
          due: labels.spokenDue(status, today),
          category,
        })}
        onPress={() => router.push(`/bills/${bill.id}`)}
        style={({ pressed }) => [
          styles.row,
          reflow.row,
          { backgroundColor: pressed ? colors.tint : 'transparent' },
        ]}
        testID={`bill-row-${bill.id}`}
      >
        <IconTile name={categoryIcons[bill.category]} />
        <View style={reflow.main}>
          <Text variant="headline">{bill.name}</Text>
          <Text variant="subhead" color="text.2">
            {labels.due(status, today)}
          </Text>
          <Text variant="footnote" color="text.3">
            {category}
          </Text>
        </View>
        <Text variant="headline" style={styles.tabular}>
          {formatInr(paise(bill.amountPaise))}
        </Text>
      </Pressable>
      {onMarkPaid && onSkip ? (
        <View style={styles.actions}>
          <Button
            variant="secondary"
            label={t('markPaid')}
            accessibilityValue={{ text: bill.name }}
            disabled={offline}
            onPress={onMarkPaid}
            testID="bill-mark-paid"
          />
          <Button
            variant="text"
            label={t('skip')}
            accessibilityValue={{ text: bill.name }}
            disabled={offline}
            onPress={onSkip}
          />
        </View>
      ) : null}
    </View>
  );
}

/** Mark paid: the bill's amount, which can be changed, added as a spend in its category. */
function MarkPaidSheet({
  bill,
  onClose,
  onPaid,
}: {
  bill: Bill | null;
  onClose: () => void;
  onPaid: (bill: Bill) => void;
}) {
  return (
    <BottomSheet visible={bill !== null} onClose={onClose} testID="mark-paid-sheet">
      {bill ? <MarkPaidForm key={bill.id} bill={bill} onClose={onClose} onPaid={onPaid} /> : null}
    </BottomSheet>
  );
}

function MarkPaidForm({
  bill,
  onClose,
  onPaid,
}: {
  bill: Bill;
  onClose: () => void;
  onPaid: (bill: Bill) => void;
}) {
  const { t } = useTranslation(BILLS);
  const { t: ts } = useTranslation(SPENDS);
  const { api } = useSession();
  const [amount, setAmount] = useState<number | null>(bill.amountPaise);
  const [problem, setProblem] = useState<string | null>(null);
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(problem ? failure : null);
  const [saving, setSaving] = useState(false);
  const online = useOnline();
  const amountField = useRef<FieldRef>(null);
  const attempt = useRef<{ key: string; amount: number } | null>(null);
  const error = amountError(amount);
  // Conflict-log 107 C11 (categories.md §8.5): a bill named "card" or "credit" asks whether its
  // purchases were logged one by one. Yes keeps only a record; No adds one spend (default Shopping).
  const isCard = CARD_BILL.test(bill.name);
  const [oneByOne, setOneByOne] = useState<'yes' | 'no' | null>(null);
  const [category, setCategory] = useState<CategoryId>('shopping');
  const picks = topCategories([]);

  // Enter in the box isn't stopped by a disabled button.
  const off = saving || !online || (isCard && oneByOne === null);

  async function confirm() {
    if (off) return;
    if (error || amount === null) {
      amountField.current?.focus();
      haptic('error');
      return;
    }
    if (attempt.current?.amount !== amount) attempt.current = { key: newIdempotencyKey(), amount };
    setSaving(true);
    setProblem(null);
    try {
      const res = await unwrap(
        api.POST('/bills/{id}/paid', {
          params: { path: { id: bill.id }, header: { 'idempotency-key': attempt.current.key } },
          body: !isCard
            ? { record: 'spend', amountPaise: amount }
            : oneByOne === 'yes'
              ? { record: 'card_bill_payment', amountPaise: amount }
              : { record: 'spend', amountPaise: amount, category },
        }),
      );
      track('bill_marked_paid', {
        on_time: istToday(Date.now()) <= bill.current.dueDate,
        created_type: isCard && oneByOne === 'yes' ? 'card_bill_payment' : 'spend',
      });
      haptic('spendSaved');
      onPaid(res.bill);
    } catch (e) {
      setFailure(errorShownOf(e));
      setProblem(
        errorCode(e) === 'network'
          ? t('offlineAction')
          : e instanceof ApiError && e.message
            ? e.message
            : t('error'),
      );
      haptic('error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Text variant="title2" accessibilityRole="header">
        {t('markSheet.title', { name: bill.name })}
      </Text>
      {isCard ? (
        <View style={styles.section}>
          <Text variant="subhead">{t('markSheet.cardQuestion')}</Text>
          <ChipGroup<'yes' | 'no'>
            label={t('markSheet.cardQuestion')}
            options={[
              { value: 'yes', label: t('markSheet.yes') },
              { value: 'no', label: t('markSheet.no') },
            ]}
            value={oneByOne}
            onChange={setOneByOne}
            testID="mark-paid-one-by-one"
          />
        </View>
      ) : (
        <Text variant="body">
          {t('markSheet.body', { category: ts(`categories.${bill.category}`) })}
        </Text>
      )}
      {isCard && oneByOne === 'no' ? (
        <CategoryPicker
          top={picks.top}
          more={picks.more}
          value={category}
          onChange={setCategory}
          label={t('markSheet.cardCategory')}
        />
      ) : null}
      <AmountInput
        ref={amountField}
        label={t('markSheet.amount')}
        value={amount}
        onChange={setAmount}
        a11yLabel={(_, words) => t('markSheet.amountA11y', { amount: words })}
        error={
          error
            ? t(
                error === 'required'
                  ? 'edit.amountRequired'
                  : error === 'tooSmall'
                    ? 'edit.amountTooSmall'
                    : 'edit.amountTooLarge',
              )
            : null
        }
        onSubmitEditing={confirm}
        testID="mark-paid-amount"
      />
      {problem ? <StatusText tone="error" text={problem} /> : null}
      <Button
        label={t('markSheet.confirm')}
        onPress={confirm}
        disabled={off}
        testID="mark-paid-confirm"
      />
      {online ? null : <StatusText variant="footnote" color="text.3" text={t('needsInternet')} />}
      <Button variant="text" label={t('markSheet.cancel')} onPress={onClose} />
    </>
  );
}

/** categories.md §8.5: the card-bill question is asked only for these names (CL 107 C11). */
const CARD_BILL = /card|credit/i;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  section: { gap: 12 },
  rowWrap: { borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: 8, gap: 4 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tabular: { fontVariant: ['tabular-nums'] },
});
