/**
 * P-Rewards (PRD §9.2): coin balance and next expiry, the streak with its last 7 days and freezes held, up to 4 earn
 * tasks and all ways to earn, ways to use coins, the 6 badges, coin history and DIS-8. Offline
 * shows the last copy and disables buying. "+N pending" adds the server's held coins and the
 * phone's guess for today (offline-sync §10). Invite friends opens P-Referral.
 */
import { FREEZE } from '@paisaroll/engine';
import {
  Loaded,
  Button,
  Card,
  Crossfade,
  Screen,
  showToast,
  SkeletonBlock,
  Text,
  useTheme,
  Disclaimer,
  Icon,
  CoinGlyph,
  StatusText,
  useReflow,
  Pressable,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt } from '@/features/art/sources';
import { istToday } from '@/features/spends/model/dates';

import { usePendingCoins } from './data/pending';
import { useRewards } from './data/rewards';
import {
  EARN_WAYS,
  freezeBlock,
  sortBadges,
  taskChip,
  taskHref,
  type CoinTask,
  type Rewards,
} from './model/rewards';
import { REWARDS } from './strings';
import { useRewardsLabels } from './ui/labels';
import { Medallion } from './ui/Medallion';
import { StreakStrip } from './ui/StreakStrip';
import { TaskDots } from './ui/TaskDots';

export function RewardsScreen({ now = Date.now }: { now?: () => number }) {
  const { t } = useTranslation(REWARDS);
  const { state, refresh } = useRewards();
  return (
    <View style={styles.fill}>
      <Screen edges={['top', 'left', 'right', 'bottom']}>
        <View style={styles.header}>
          <Text variant="title1" accessibilityRole="header" style={styles.flex}>
            {t('title')}
          </Text>
          <Button
            variant="text"
            label={t('close')}
            onPress={() => router.back()}
            testID="rewards-close"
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
                testID="rewards-retry"
              />
            </View>
          ) : null}
          {state.kind === 'ready' ? (
            <Content data={state.data} offline={state.offline} today={istToday(now())} />
          ) : null}
        </Loaded>
      </Screen>
    </View>
  );
}

function Content({ data, offline, today }: { data: Rewards; offline: boolean; today: string }) {
  const { t } = useTranslation(REWARDS);
  const labels = useRewardsLabels(today);
  const reflow = useReflow();
  const { coins, streak } = data;
  const block = freezeBlock(streak.freezesHeld, coins.balance);
  const pending = usePendingCoins(coins, streak);
  const [allWays, setAllWays] = useState(false);
  const needsSetup = coins.tasks.some((x) => x.reason === 'tracker_setup' && x.state !== 'earned');

  // A badge earned since this screen last had them: its tile animates, with a Toast
  // (motion-haptics.md §5). No haptic (§6.5).
  const earned = data.badges.filter((b) => b.earnedAt !== null);
  const names = earned.map((b) => labels.badge(b).name);
  const known = useRef(names);
  useEffect(() => {
    const fresh = names.filter((n) => !known.current.includes(n));
    known.current = names;
    if (fresh.length > 0) showToast(t('badges.new', { badge: fresh.join(', ') }));
  });

  return (
    <View style={styles.section}>
      {offline ? <StatusText color="text.2" text={t('offlineList')} /> : null}

      <Card testID="rewards-balance">
        <View style={styles.balance}>
          <CoinGlyph size={48} />
          <View style={styles.flex}>
            <Crossfade value={coins.balance}>
              <Text variant="title2" style={styles.tabular}>
                {t('coins', { count: coins.balance })}
              </Text>
            </Crossfade>
            <Text variant="subhead" color="text.2">
              {t('balance.noCashValue')}
            </Text>
          </View>
        </View>
        {pending > 0 ? (
          <Text
            variant="subhead"
            color="text.2"
            style={styles.tabular}
            accessibilityLabel={t('balance.pendingA11y', { count: pending })}
            testID="rewards-pending"
          >
            {t('balance.pending', { count: pending })}
          </Text>
        ) : null}
        {coins.nextExpiry ? (
          <Text
            variant="subhead"
            color="text.2"
            accessibilityLabel={t('balance.expiry', {
              count: coins.nextExpiry.coins,
              date: labels.date(coins.nextExpiry.on, true),
            })}
          >
            {t('balance.expiry', {
              count: coins.nextExpiry.coins,
              date: labels.date(coins.nextExpiry.on),
            })}
          </Text>
        ) : null}
      </Card>

      <Card testID="rewards-streak" style={styles.card}>
        <Text variant="subhead" color="text.2">
          {t('streak.title')}
        </Text>
        <Crossfade value={streak.current}>
          <Text variant="title2" style={styles.tabular}>
            {streak.current > 0 ? t('streak.days', { count: streak.current }) : t('streak.start')}
          </Text>
        </Crossfade>
        {streak.days ? <StreakStrip days={streak.days} /> : null}
        <Text variant="subhead" color="text.2">
          {streak.freezesHeld > 0
            ? t('streak.freezes', { count: streak.freezesHeld })
            : t('streak.noFreezes')}
        </Text>
        {streak.freezesHeld < FREEZE.maxHeld ? (
          <Button
            variant="secondary"
            label={t('streak.getFreeze')}
            disabled={offline}
            onPress={() => router.push('/rewards/freeze')}
            testID="rewards-get-freeze"
          />
        ) : null}
        <Button
          variant="text"
          label={t('streak.howItWorks')}
          onPress={() => router.push('/rewards/streak')}
          testID="rewards-how-streaks"
        />
      </Card>

      <Text variant="title3" accessibilityRole="header">
        {t('earn.title')}
      </Text>
      {coins.tasks.map((task) => (
        <TaskRow key={task.reason} task={task} setUp={!needsSetup} />
      ))}
      <Button
        variant="text"
        label={t(allWays ? 'earn.fewer' : 'earn.allWays')}
        accessibilityState={{ expanded: allWays }}
        onPress={() => setAllWays((v) => !v)}
        testID="rewards-all-ways"
      />
      {allWays
        ? EARN_WAYS.map((w) => (
            <Row
              key={w.reason}
              title={t(`earn.reasons.${w.reason}`)}
              trailing={t('plusCoins', { count: w.coins })}
              coin
              testID={`rewards-way-${w.reason}`}
            />
          ))
        : null}

      <Text variant="title3" accessibilityRole="header">
        {t('use.title')}
      </Text>
      <View style={[styles.row, reflow.row]} testID="rewards-use-freeze-row">
        <View style={reflow.main}>
          <Text variant="headline">{t('use.freeze')}</Text>
          <Text variant="subhead" color="text.2">
            {block?.kind === 'maxHeld'
              ? t('use.maxHeld', { count: block.max })
              : block?.kind === 'needMore'
                ? t('use.needMore', { count: block.more })
                : t('use.cost', { count: FREEZE.costCoins })}
          </Text>
        </View>
        {block === null ? (
          <Button
            variant="secondary"
            label={t('use.use')}
            accessibilityLabel={t('use.useNamed', { name: t('use.freeze') })}
            disabled={offline}
            onPress={() => router.push('/rewards/freeze')}
            testID="rewards-use-freeze"
          />
        ) : null}
      </View>
      <Row
        title={t('use.themes')}
        subtitle={t('use.themesBody')}
        onPress={() => router.push('/rewards/themes')}
        testID="rewards-open-themes"
      />
      {offline ? (
        <Text variant="footnote" color="text.3">
          {t('needsInternet')}
        </Text>
      ) : null}

      <Text variant="title3" accessibilityRole="header">
        {t('badges.title')}
      </Text>
      {/* PROPOSED: only while none is earned; the locked badges below stay. */}
      {earned.length === 0 ? <ArtObject source={emptyArt.badges} /> : null}
      <View style={styles.grid}>
        {sortBadges(data.badges).map((b) => {
          const badge = labels.badge(b);
          return (
            <Pressable
              key={b.badge}
              accessibilityRole="button"
              accessibilityLabel={badge.a11y}
              onPress={() => router.push(`/rewards/badge/${b.badge}`)}
              style={styles.badge}
              testID={`rewards-badge-${b.badge}`}
            >
              <Medallion badge={b.badge} earned={b.earnedAt !== null} />
              <Text variant="subhead" style={styles.center}>
                {badge.name}
              </Text>
              <Text variant="caption" color="text.2" style={styles.center}>
                {badge.line}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Row
        title={t('invite')}
        onPress={() => router.push('/invite?from=rewards')}
        testID="rewards-open-invite"
      />
      <Row
        title={t('history.open')}
        onPress={() => router.push('/rewards/history')}
        testID="rewards-open-history"
      />
      <Disclaimer text={t('disclaimer')} testID="rewards-disclaimer" />
    </View>
  );
}

/** ListRow, Task variant (components.md §11; interaction-pass RW2): opens where the task is done. */
function TaskRow({ task, setUp }: { task: CoinTask; setUp: boolean }) {
  const { t } = useTranslation(REWARDS);
  const chip = taskChip(task);
  const href = taskHref(task, setUp);
  const label =
    chip.kind === 'earned'
      ? t('earn.earned', { count: chip.count })
      : chip.kind === 'daysLeft'
        ? t('earn.daysLeft', { count: chip.count })
        : chip.kind === 'inProgress'
          ? t('earn.inProgress')
          : t('plusCoins', { count: chip.count });
  // Only the 7-day task has steps to finish; the others' progress is how much of a cap is used.
  const progress = chip.kind === 'daysLeft' ? task.progress : null;
  return (
    <Row
      title={t(`earn.reasons.${task.reason}`)}
      trailing={label}
      coin={chip.kind === 'earned' || chip.kind === 'reward'}
      dots={progress}
      onPress={href ? () => router.push(href) : undefined}
      testID={`rewards-task-${task.reason}`}
    />
  );
}

/** ListRow (components.md §11): title, optional subtitle, a trailing tag or a chevron. */
function Row({
  title,
  subtitle,
  trailing,
  coin = false,
  dots,
  onPress,
  testID,
}: {
  title: string;
  subtitle?: string;
  trailing?: string;
  /** `trailing` is an amount of coins. */
  coin?: boolean;
  /** Steps done out of the total, drawn under the title with `trailing` beside them. */
  dots?: { done: number; total: number } | null;
  onPress?: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  const reflow = useReflow();
  const tag = trailing ? (
    <View style={styles.coins}>
      {coin ? <CoinGlyph size={16} /> : null}
      <Text variant="subhead" color="text.2" style={styles.tabular}>
        {trailing}
      </Text>
    </View>
  ) : null;
  const body = (
    <>
      <View style={reflow.main}>
        <Text variant="headline">{title}</Text>
        {subtitle ? (
          <Text variant="subhead" color="text.2">
            {subtitle}
          </Text>
        ) : null}
        {dots ? (
          <View style={styles.progress}>
            <TaskDots done={dots.done} total={dots.total} />
            {tag}
          </View>
        ) : null}
      </View>
      {dots ? null : tag}
      {onPress ? <Icon name="chevron_right" size={16} color="text.3" /> : null}
    </>
  );
  if (!onPress)
    return (
      <View
        accessible
        style={[styles.row, reflow.row, { borderBottomColor: colors['border.subtle'] }]}
        testID={testID}
      >
        {body}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, trailing].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        reflow.row,
        {
          borderBottomColor: colors['border.subtle'],
          backgroundColor: pressed ? colors.tint : 'transparent',
        },
      ]}
      testID={testID}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  section: { gap: 16 },
  card: { gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  balance: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  coins: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  progress: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 },
  badge: { width: '50%', alignItems: 'center', gap: 4, minHeight: 48, paddingHorizontal: 4 },
  center: { textAlign: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
});
