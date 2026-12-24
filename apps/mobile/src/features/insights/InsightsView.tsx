/**
 * P-Insights, the Insights view of the Spends tab (PRD §8.2): spent so far, plan vs actual per
 * bucket with the status in words (one line each, and what has no plan and no spend folded:
 * interaction-pass.md IN3), the Monthly Roll, the money type card, two insight tiles, the goal tip,
 * and links to day by day, your month and the report card. Server-computed; the last copy shows
 * offline. No pie or donut charts (plan §5.7 rule 8); no score anywhere.
 */
import { radii } from '@paisaroll/design-tokens';
import { paise } from '@paisaroll/engine';
import {
  Loaded,
  AmountText,
  Button,
  Card,
  Icon,
  SkeletonBlock,
  Text,
  useTheme,
  Disclaimer,
  StatusText,
  Pressable,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/core/session/SessionProvider';
import { TabSavedLine } from '@/core/shell/OfflineBanner';
import { useShownEvent } from '@/core/telemetry/screens';
import { track } from '@/core/telemetry';
import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt } from '@/features/art/sources';
import { insightText } from '@/features/home/model/insight';
import { markMoneyTypeRevealSeen, moneyTypeRevealSeen } from '@/features/home/model/prompts';
import { HOME } from '@/features/home/strings';

import { useInsightsSummary, useMoneyType } from './data/insights';
import { bucketStatus, daysBetweenIso, type Summary } from './model/insights';
import { INSIGHTS } from './strings';
import { useInsightLabels } from './ui/labels';
import { LinkRow } from './ui/LinkRow';

/** `cycle`: a closed cycle's start, for P-Spends in a past cycle (conflict-log 107 L3). */
export function InsightsView({ cycle }: { cycle?: string } = {}) {
  const { t } = useTranslation(INSIGHTS);
  const { state, refresh } = useInsightsSummary(cycle);
  useRevealOnFirstUnlock();

  return (
    <View style={styles.root} testID="insights">
      <Loaded
        skeleton={
          state.kind === 'loading' || state.kind === 'signedOut' ? (
            <SkeletonBlock height={240} />
          ) : null
        }
      >
        {state.kind === 'loading' || state.kind === 'signedOut' ? null : state.kind === 'offline' ||
          state.kind === 'error' ? (
          <View style={styles.section}>
            <ArtObject source={state.kind === 'offline' ? emptyArt.offline : emptyArt.error} />
            <StatusText text={t(state.kind === 'offline' ? 'offline' : 'error')} />
            <Button variant="secondary" label={t('retry')} onPress={refresh} />
          </View>
        ) : (
          <>
            {state.offline ? <TabSavedLine color="text.2" text={t('offlineCached')} /> : null}
            <Ready summary={state.data} />
          </>
        )}
      </Loaded>
    </View>
  );
}

function Ready({ summary }: { summary: Summary }) {
  const { t } = useTranslation(INSIGHTS);
  const { t: th } = useTranslation(HOME);
  const { colors } = useTheme();
  const l = useInsightLabels();
  const spent = l.both((f) => t('header.spent', { amount: f(summary.spentPaise) }));
  const bps = summary.vsLastCycleBps;
  const hasPlan = summary.buckets.some((b) => b.plannedPaise !== null);
  const scale = Math.max(
    1,
    ...summary.buckets.map((b) => Math.max(b.actualPaise, b.plannedPaise ?? 0)),
  );
  useShownEvent('insights_viewed', {
    has_plan: hasPlan,
    has_money_type: summary.moneyType.status === 'ready',
    has_grade: summary.reportCard.status === 'ready',
  });
  const tiles = summary.tiles.flatMap((tile) => {
    const words = (inr: (p: number) => string, day: (iso: string) => string) =>
      insightText(tile, {
        t: (k, v) => String(th(k as never, v as never)),
        category: l.category,
        day,
        inr,
      });
    const text = words(l.inr, l.shortDay);
    return text ? [{ tile, text, a11y: words(l.words, l.longDay) ?? text }] : [];
  });

  // IN3. An unknown plan (null) is not zero, so it never folds away (CLAUDE.md §6 rule 2).
  const [unfolded, setUnfolded] = useState(false);
  const folded = summary.buckets.filter((b) => b.plannedPaise === 0 && b.actualPaise === 0);
  const open = summary.buckets.filter((b) => !folded.includes(b));
  const foldedLine = t('plan.folded', {
    buckets: folded.map((b) => l.bucket(b.bucket)).join(', '),
  });
  const bucketRow = (b: Summary['buckets'][number]) => {
    const state = bucketStatus(b, summary.roll);
    const status = l.status(state);
    const s = l.both((f) =>
      b.plannedPaise === null
        ? t('plan.spentOnly', { spent: f(b.actualPaise) })
        : t('plan.line', { planned: f(b.plannedPaise), spent: f(b.actualPaise) }),
    );
    const name = l.bucket(b.bucket);
    const a11y =
      b.plannedPaise === null
        ? t('plan.a11yNoPlan', {
            bucket: name,
            spent: l.words(b.actualPaise),
            status: status.a11y,
          })
        : t('plan.a11y', {
            bucket: name,
            spent: l.words(b.actualPaise),
            planned: l.words(b.plannedPaise),
            status: status.a11y,
          });
    const over =
      b.plannedPaise !== null && b.bucket !== 'lifestyle' && b.actualPaise > b.plannedPaise;
    return (
      <View key={b.bucket} style={styles.bucket}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={a11y}
          accessibilityHint={t('plan.open')}
          onPress={() => router.push(`/insights/bucket/${b.bucket}`)}
          style={styles.row}
          testID={`insights-bucket-${b.bucket}`}
        >
          <View style={styles.top}>
            <Text variant="headline" style={styles.grow}>
              {name}
            </Text>
            <Text variant="footnote" color="text.2" style={styles.shrink}>
              {s.text}
            </Text>
          </View>
          <View style={[styles.track, { backgroundColor: colors.tint }]}>
            <View
              style={[
                styles.fill,
                {
                  width: `${(Math.min(b.actualPaise, scale) / scale) * 100}%`,
                  backgroundColor: colors.primary,
                },
              ]}
            />
            {b.plannedPaise !== null ? (
              // components.md §17: planned marker, 2 ink with a bg gap each side.
              <View
                style={[
                  styles.marker,
                  {
                    left: `${(b.plannedPaise / scale) * 100}%`,
                    backgroundColor: colors.ink,
                    borderColor: colors.bg,
                  },
                ]}
              />
            ) : null}
          </View>
          <View style={styles.status}>
            <Icon
              name={state.kind === 'within' ? 'check_circle' : 'info'}
              size={16}
              testID={`insights-status-icon-${b.bucket}`}
            />
            <Text variant="footnote" style={styles.shrink}>
              {status.text}
            </Text>
          </View>
        </Pressable>
        {over ? (
          <Button
            variant="text"
            label={t('plan.updatePlan')}
            onPress={() => router.push('/plan/inputs/2')}
            testID={`insights-update-plan-${b.bucket}`}
          />
        ) : null}
      </View>
    );
  };

  const tip = summary.goalTip;
  const tipWeeks = tip?.oldDate ? Math.floor(daysBetweenIso(tip.newDate, tip.oldDate) / 7) : null;

  return (
    <>
      <View style={styles.section}>
        <Text variant="title2" accessibilityLabel={spent.a11y}>
          {spent.text}
        </Text>
        {bps !== null ? (
          <Text variant="body" color="text.2">
            {bps === 0
              ? t('header.same')
              : t(bps < 0 ? 'header.less' : 'header.more', {
                  pct: Math.round(Math.abs(bps) / 100),
                })}
          </Text>
        ) : null}
      </View>

      <View style={styles.section}>
        <Text variant="title3" accessibilityRole="header">
          {t('plan.title')}
        </Text>
        {!hasPlan ? (
          <Card>
            <Text variant="body">{t('plan.findLevel')}</Text>
            <Button
              label={t('plan.findLevelAction')}
              onPress={() => router.push('/quiz')}
              testID="insights-find-level"
            />
          </Card>
        ) : null}
        {open.map(bucketRow)}
        {folded.length > 0 ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={foldedLine}
              accessibilityState={{ expanded: unfolded }}
              onPress={() => setUnfolded(!unfolded)}
              style={[styles.top, styles.fold]}
              testID="insights-fold"
            >
              <Text variant="subhead" color="text.2" style={styles.flex}>
                {foldedLine}
              </Text>
              <View style={{ transform: [{ rotate: unfolded ? '-90deg' : '90deg' }] }}>
                <Icon name="chevron_right" size={20} color="text.3" />
              </View>
            </Pressable>
            {unfolded ? folded.map(bucketRow) : null}
          </>
        ) : null}
      </View>

      {summary.roll ? (
        <Card testID="insights-roll" style={styles.section}>
          <Text variant="title3" accessibilityRole="header">
            {t('roll.title')}
          </Text>
          {(
            [
              ['available', summary.roll.availablePaise],
              ['used', summary.roll.usedPaise],
              ['left', summary.roll.leftPaise],
            ] as const
          ).map(([k, p]) => (
            <View key={k} style={styles.top}>
              <Text variant="body" style={styles.grow}>
                {t(`roll.${k}`)}
              </Text>
              <AmountText paise={paise(p)} variant="amountM" />
            </View>
          ))}
          {summary.roll.beyondRollPaise > 0 ? (
            <SpokenText
              line={l.both((f) => t('roll.beyond', { amount: f(summary.roll!.beyondRollPaise) }))}
            />
          ) : null}
        </Card>
      ) : null}

      <MoneyTypeCard summary={summary} />

      <View style={styles.section}>
        <Text variant="title3" accessibilityRole="header">
          {t('tiles.title')}
        </Text>
        {/* Conflict-log 107 I1: "Add a few more spends" only while the 10-spend rule locks the
            tiles; past that, an empty pool simply shows no tile. */}
        {summary.tilesLocked ? (
          <Card>
            <ArtObject source={emptyArt.insights} />
            <Text variant="body">{t('tiles.locked')}</Text>
          </Card>
        ) : (
          tiles.map(({ tile, text, a11y }) => {
            const filter = tile.filter?.category;
            const body = (
              <Text variant="body" style={styles.flex}>
                {text}
              </Text>
            );
            return filter ? (
              <Card
                key={tile.key}
                accessibilityLabel={a11y}
                accessibilityHint={t('tiles.open')}
                onPress={() => {
                  track('insight_tile_tapped', { insight_code: tile.key });
                  router.push({ pathname: '/entries', params: { category: filter } });
                }}
                testID={`insights-tile-${tile.key}`}
              >
                {body}
              </Card>
            ) : (
              <Card
                key={tile.key}
                accessible
                accessibilityLabel={a11y}
                testID={`insights-tile-${tile.key}`}
              >
                {body}
              </Card>
            );
          })
        )}
        {tip ? (
          <Button
            variant="secondary"
            label={
              tipWeeks !== null
                ? t('goalTip.weeks', { category: l.category(tip.category), count: tipWeeks })
                : t('goalTip.byDate', {
                    category: l.category(tip.category),
                    date: l.shortDay(tip.newDate),
                  })
            }
            accessibilityLabel={
              tipWeeks === null
                ? t('goalTip.byDate', {
                    category: l.category(tip.category),
                    date: l.longDay(tip.newDate),
                  })
                : undefined
            }
            onPress={() => {
              track('goal_tip_tapped');
              router.push(`/goals/${tip.goalId}/edit`);
            }}
            testID="insights-goal-tip"
          />
        ) : null}
      </View>

      <View>
        <LinkRow
          label={t('links.dayMap')}
          onPress={() => router.push('/insights/daymap')}
          testID="insights-daymap-open"
        />
        <LinkRow
          label={t('links.yourMonth')}
          onPress={() => router.push('/monthly-read?from=insights')}
          testID="insights-monthly-read-open"
        />
        <LinkRow
          label={t('links.pastMonths')}
          onPress={() => router.push('/cycles?from=insights')}
          testID="insights-past-months-open"
        />
        <LinkRow
          label={t('links.reportCard')}
          onPress={() => router.push('/insights/grade')}
          testID="insights-grade-open"
        />
      </View>
      <Disclaimer text={t('dis1')} testID="insights-dis-1" />
    </>
  );
}

/** PRD §8.2 row 4: the dark money type card, with the grade chip once there is one. */
function MoneyTypeCard({ summary }: { summary: Summary }) {
  const { t } = useTranslation(INSIGHTS);
  const { colors } = useTheme();
  const l = useInsightLabels();
  const mt = summary.moneyType;
  const rc = summary.reportCard;
  if (mt.status === 'locked')
    return (
      <Card variant="hero" testID="insights-money-type">
        <Text variant="subhead" color="onDark.muted">
          {t('moneyType.title')}
        </Text>
        <Text variant="body" color="text.onInverse">
          {t('moneyType.locked')}
        </Text>
      </Card>
    );
  const name = l.type(mt.type);
  const proof = l.proof(mt.type, mt.proof);
  const grade = rc.status === 'ready' ? t('moneyType.grade', { grade: rc.overall }) : null;
  const gradeSpoken =
    rc.status === 'ready' ? t('moneyType.grade', { grade: t(`grade.spoken.${rc.overall}`) }) : null;
  const a11y = [
    t('moneyType.title'),
    name,
    proof.a11y,
    mt.soFar ? t('moneyType.soFar') : null,
    gradeSpoken,
  ]
    .filter(Boolean)
    .join('. ');
  return (
    <Card
      variant="hero"
      style={styles.section}
      accessibilityLabel={a11y}
      accessibilityHint={t('moneyType.open')}
      onPress={() => router.push('/insights/money-type')}
      testID="insights-money-type-open"
    >
      <Text variant="subhead" color="onDark.muted">
        {t('moneyType.title')}
      </Text>
      <Text variant="title2" color="text.onInverse">
        {name}
      </Text>
      <Text variant="body" color="text.onInverse">
        {proof.text}
      </Text>
      {mt.soFar ? (
        <Text variant="footnote" color="onDark.muted">
          {t('moneyType.soFar')}
        </Text>
      ) : null}
      {grade ? (
        <View style={[styles.chip, { borderColor: colors['accent.onInverse'] }]}>
          <Text variant="callout" color="accent.onInverse">
            {grade}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

function SpokenText({ line }: { line: { text: string; a11y: string } }) {
  return (
    <Text variant="body" accessibilityLabel={line.a11y}>
      {line.text}
    </Text>
  );
}

const styles = StyleSheet.create({
  root: { gap: 24 },
  section: { gap: 8 },
  bucket: { gap: 4 },
  row: { gap: 6, minHeight: 48 },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
  flex: { flex: 1 },
  // Grows but keeps its width, so the amounts wrap under it at large text.
  grow: { flexGrow: 1 },
  shrink: { flexShrink: 1 },
  status: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  fold: { minHeight: 48 },
  track: { height: 8, borderRadius: radii.pill, overflow: 'visible' },
  fill: { height: 8, borderRadius: radii.pill },
  marker: {
    position: 'absolute',
    top: -4,
    marginLeft: -3,
    width: 6,
    height: 16,
    borderLeftWidth: 2,
    borderRightWidth: 2,
  },
  chip: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
});

/**
 * Conflict-log 107 C4: the first time Insights opens after the money type unlocks, P-MoneyTypeReveal
 * opens on top (shown once, PRD §8.7). Read from /insights/money-type, the reveal's own source.
 */
function useRevealOnFirstUnlock() {
  const { userId } = useSession();
  const { state } = useMoneyType();
  const unlocked = state.kind === 'ready' && state.data.current.status === 'ready';
  useEffect(() => {
    if (!unlocked || !userId || moneyTypeRevealSeen(userId)) return;
    markMoneyTypeRevealSeen(userId);
    router.push('/insights/money-type/reveal');
  }, [unlocked, userId]);
}
