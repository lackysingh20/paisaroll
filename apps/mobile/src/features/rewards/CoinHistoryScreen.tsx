/**
 * P-CoinHistory (PRD §9.3): the ledger newest first: earned, used, expired and taken back, each
 * with the reason in words, the coins (+/−) and the date. "Show more" reads the next page.
 * Referral coins held for review (`GET /coins/pending`) come first, labelled pending with the
 * expected date; the friend is never named. If they can't load, the ledger shows without them.
 */
import {
  CoinGlyph,
  AnimatedList,
  Loaded,
  Button,
  EmptyState,
  Screen,
  SkeletonBlock,
  Text,
  useTheme,
  Disclaimer,
  StatusText,
  useReflow,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt } from '@/features/art/sources';
import { unwrap } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';
import { errorCode } from '@/features/spends/data/remote';
import { istToday } from '@/features/spends/model/dates';

import { useCoinHistory, usePendingCoinItems } from './data/rewards';
import type { CoinEntry, PendingCoin } from './model/rewards';
import { REWARDS } from './strings';
import { useRewardsLabels } from './ui/labels';

export function CoinHistoryScreen({ now = Date.now }: { now?: () => number }) {
  const { t } = useTranslation(REWARDS);
  const { api } = useSession();
  const { state, refresh, set } = useCoinHistory();
  const pendingState = usePendingCoinItems().state;
  const held = pendingState.kind === 'ready' ? pendingState.data : [];
  const [loadingMore, setLoadingMore] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const today = istToday(now());

  async function more(entries: CoinEntry[], cursor: string) {
    setLoadingMore(true);
    setProblem(null);
    try {
      const page = await unwrap(api.GET('/coins/history', { params: { query: { cursor } } }));
      set({ entries: [...entries, ...page.entries], nextCursor: page.nextCursor });
    } catch (e) {
      setProblem(t(errorCode(e) === 'network' ? 'needsInternet' : 'error'));
    } finally {
      setLoadingMore(false);
    }
  }

  const ready = state.kind === 'ready' ? state.data : null;
  const items: Item[] = ready
    ? [...held.map((pending) => ({ pending })), ...ready.entries.map((entry) => ({ entry }))]
    : [];

  const header = (
    <View style={[styles.top, items.length > 0 && styles.beforeRows]}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t('history.title')}
        </Text>
        <Button
          variant="text"
          label={t('close')}
          onPress={() => router.back()}
          testID="rewards-history-close"
        />
      </View>
      <Loaded skeleton={state.kind === 'loading' ? <SkeletonBlock height={160} /> : null}>
        {state.kind === 'offline' || state.kind === 'error' ? (
          <View style={styles.section}>
            <ArtObject source={state.kind === 'offline' ? emptyArt.offline : emptyArt.error} />
            <StatusText text={t(state.kind === 'offline' ? 'offlineNoCopy' : 'error')} />
            <Button
              variant="secondary"
              label={t('retry')}
              onPress={refresh}
              testID="rewards-history-retry"
            />
          </View>
        ) : null}
        {ready && items.length === 0 ? (
          <EmptyState
            icon="history"
            art={emptyArt.coins}
            title={t('history.emptyTitle')}
            body={t('history.emptyBody')}
          />
        ) : null}
        {state.kind === 'ready' && state.offline && items.length > 0 ? (
          <StatusText color="text.2" text={t('offlineList')} />
        ) : null}
      </Loaded>
    </View>
  );
  const footer = ready ? (
    <View style={styles.bottom}>
      {problem ? <StatusText tone="error" text={problem} /> : null}
      {ready.nextCursor ? (
        <Button
          variant="secondary"
          label={t('history.more')}
          disabled={loadingMore}
          onPress={() => {
            if (ready.nextCursor) void more(ready.entries, ready.nextCursor);
          }}
          testID="rewards-history-more"
        />
      ) : null}
      <Disclaimer text={t('disclaimer')} />
    </View>
  ) : undefined;

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']} scroll={false} contentStyle={styles.screen}>
      <AnimatedList
        items={items}
        keyOf={keyOf}
        // Rows only come in pages: each just appears.
        listKey={String(items.length)}
        loading={state.kind === 'loading'}
        header={header}
        footer={footer}
        contentContainerStyle={styles.content}
        renderItem={(item) =>
          'pending' in item ? (
            <PendingRow item={item.pending} today={today} />
          ) : (
            <EntryRow entry={item.entry} today={today} />
          )
        }
      />
    </Screen>
  );
}

type Item = { pending: PendingCoin } | { entry: CoinEntry };
const keyOf = (item: Item) => ('pending' in item ? `pending-${item.pending.id}` : item.entry.id);

function EntryRow({ entry, today }: { entry: CoinEntry; today: string }) {
  const { t } = useTranslation(REWARDS);
  const { colors } = useTheme();
  const labels = useRewardsLabels(today);
  const reflow = useReflow();
  const type = t(`history.types.${entry.type}`);
  const reason = entry.detail
    ? t(`history.details.${entry.detail}`)
    : entry.reason in rewardsSpendReasons
      ? t(`history.spendReasons.${entry.reason as keyof typeof rewardsSpendReasons}`)
      : t(
          `earn.reasons.${entry.reason as Exclude<CoinEntry['reason'], keyof typeof rewardsSpendReasons>}`,
        );
  const coins =
    entry.coins >= 0
      ? t('plusCoins', { count: entry.coins })
      : t('minusCoins', { count: -entry.coins });
  const date = labels.date(entry.on);
  const spoken = labels.date(entry.on, true);
  return (
    <View
      accessible
      accessibilityLabel={t('history.rowA11y', { type, reason, coins, date: spoken })}
      style={[styles.row, reflow.row, { borderBottomColor: colors['border.subtle'] }]}
      testID={`rewards-history-${entry.id}`}
    >
      <View style={reflow.main}>
        <Text variant="headline">{reason}</Text>
        <Text variant="subhead" color="text.2">
          {t('history.line', { type, date })}
        </Text>
      </View>
      <View style={styles.coins}>
        <CoinGlyph size={16} />
        <Text variant="headline" style={styles.tabular}>
          {coins}
        </Text>
      </View>
    </View>
  );
}

function PendingRow({ item, today }: { item: PendingCoin; today: string }) {
  const { t } = useTranslation(REWARDS);
  const { colors } = useTheme();
  const labels = useRewardsLabels(today);
  const reflow = useReflow();
  const type = t('history.pending');
  const reason = t(`earn.reasons.${item.reason}`);
  const coins = t('plusCoins', { count: item.coins });
  const date = t('history.expected', { date: labels.date(item.expectedOn) });
  const spoken = t('history.expected', { date: labels.date(item.expectedOn, true) });
  return (
    <View
      accessible
      accessibilityLabel={t('history.rowA11y', { type, reason, coins, date: spoken })}
      style={[styles.row, reflow.row, { borderBottomColor: colors['border.subtle'] }]}
      testID={`rewards-history-pending-${item.id}`}
    >
      <View style={reflow.main}>
        <Text variant="headline">{reason}</Text>
        <Text variant="subhead" color="text.2">
          {t('history.line', { type, date })}
        </Text>
      </View>
      <View style={styles.coins}>
        <CoinGlyph size={16} />
        <Text variant="headline" color="text.2" style={styles.tabular}>
          {coins}
        </Text>
      </View>
    </View>
  );
}

const rewardsSpendReasons = {
  streak_freeze: true,
  wrap_theme: true,
  expiry: true,
  reversal: true,
} as const;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  section: { gap: 16 },
  // The list scrolls instead of the Screen, with the Screen's own padding and gap.
  screen: { padding: 0 },
  content: { flexGrow: 1, padding: 16 },
  top: { gap: 24 },
  beforeRows: { marginBottom: 16 },
  bottom: { gap: 16, marginTop: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 72,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  coins: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tabular: { fontVariant: ['tabular-nums'] },
});
