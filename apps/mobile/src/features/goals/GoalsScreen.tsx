/**
 * P-Goals (PRD §7.2): the emergency fund on top (or "Start your emergency fund"), custom goals,
 * New goal (up to 5 custom goals), a collapsed Achieved group, and the empty state, whose tiles start
 * a goal (interaction-pass GL2). Each active goal
 * has Add money (interaction-pass GL1), which also works offline (conflict-log 103). Offline shows the
 * saved list and disables New goal with "Needs internet" (PRD §7.7).
 */
import {
  Loaded,
  AnimatedList,
  AnimatedRows,
  Button,
  Card,
  EmptyState,
  Screen,
  SkeletonBlock,
  Text,
  StatusText,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt, goalArt } from '@/features/art/sources';
import { OfflineBanner } from '@/core/shell/OfflineBanner';
import { useErrorShown } from '@/core/telemetry/screens';
import { istToday } from '@/features/spends/model/dates';
import { MoreRows } from '@/features/spends/ui/MoreRows';

import { remoteErrorShown, useGoalPages, useQueuedDeposits } from './data/goals';
import { reachLine, useSuggestedAssessment } from './GoalEditScreen';
import { canAddCustomGoal, CUSTOM_TILES, splitGoals, type Goal } from './model/goals';
import { GOALS } from './strings';
import { GoalProgress } from './ui/GoalProgress';
import { useGoalLabels } from './ui/labels';
import { SuggestionChip } from './ui/SuggestionChip';

export function GoalsScreen({ now = Date.now }: { now?: () => number }) {
  const { t } = useTranslation(GOALS);
  const labels = useGoalLabels();
  const { state, refresh, more, loadMore, nearEnd } = useGoalPages();
  useErrorShown(remoteErrorShown(state));
  const [showAchieved, setShowAchieved] = useState(false);
  const today = istToday(now());
  const queued = useQueuedDeposits();

  const row = (goal: Goal, withPace: boolean) => (
    <GoalProgress
      key={goal.id}
      goal={goal}
      savedOf={labels.savedOf(goal, today)}
      queued={labels.queued(goal, queued)}
      pace={withPace && goal.status === 'active' ? labels.pace(goal) : null}
      onPress={() => router.push(`/goals/${goal.id}`)}
      addMoney={{
        onPress: () => router.push(`/goals/${goal.id}/deposit`),
        testID: `goal-add-${goal.id}`,
      }}
      testID={`goal-${goal.id}`}
    />
  );

  const achieved = state.kind === 'ready' && showAchieved ? splitGoals(state.data).achieved : [];

  const header = (
    <View style={[styles.top, (achieved.length > 0 || more.kind !== 'idle') && styles.beforeRows]}>
      <OfflineBanner tab="goals" />
      <Text variant="title1" accessibilityRole="header">
        {t('title')}
      </Text>
      {state.kind === 'signedOut' ? (
        <EmptyState
          icon="flag"
          art={emptyArt.goals}
          title={t('list.emptyTitle')}
          body={t('list.emptyBody')}
        />
      ) : null}
      <Loaded skeleton={state.kind === 'loading' ? <SkeletonBlock height={160} /> : null}>
        {state.kind === 'offline' || state.kind === 'error' ? (
          <View style={styles.section}>
            <ArtObject source={state.kind === 'offline' ? emptyArt.offline : emptyArt.error} />
            <StatusText text={t(state.kind === 'offline' ? 'offlineNoCopy' : 'error')} />
            <Button variant="secondary" label={t('retry')} onPress={refresh} />
          </View>
        ) : null}
        {state.kind === 'ready' ? (
          <Ready
            goals={state.data}
            offline={state.offline}
            row={row}
            showAchieved={showAchieved}
            onToggleAchieved={() => setShowAchieved((v) => !v)}
          />
        ) : null}
      </Loaded>
    </View>
  );

  return (
    <View style={styles.fill}>
      <Screen scroll={false} contentStyle={styles.screen}>
        <AnimatedList
          items={achieved}
          keyOf={(g) => g.id}
          // Opened or closed is a new list: its rows just appear.
          listKey={String(showAchieved)}
          gap={GAP}
          header={header}
          footer={
            <MoreRows
              more={more}
              loadMore={loadMore}
              words={{ offline: t('offlineNoCopy'), error: t('error'), retry: t('retry') }}
              testID="goals-more"
            />
          }
          onNearEnd={nearEnd}
          contentContainerStyle={styles.content}
          renderItem={(g) => (
            <View style={styles.achieved} testID={`goal-achieved-${g.id}`}>
              <Text variant="caption" color="primary">
                {t('detail.achievedBadge')}
              </Text>
              {row(g, false)}
            </View>
          )}
        />
      </Screen>
    </View>
  );
}

function Ready({
  goals,
  offline,
  row,
  showAchieved,
  onToggleAchieved,
}: {
  goals: Goal[];
  offline: boolean;
  row: (goal: Goal, withPace: boolean) => ReactNode;
  showAchieved: boolean;
  onToggleAchieved: () => void;
}) {
  const { t } = useTranslation(GOALS);
  const { emergency, active, achieved } = splitGoals(goals);
  const canAdd = canAddCustomGoal(goals);
  const newGoal = () => router.push('/goals/new');
  return (
    <View style={styles.section}>
      {offline ? <StatusText color="text.2" text={t('offlineList')} /> : null}
      {emergency ? (
        row(emergency, true)
      ) : (
        <Card variant="outlined" style={styles.section}>
          <SuggestedTarget />
          <Button
            variant="secondary"
            label={t('list.efStart')}
            accessibilityLabel={offline ? `${t('list.efStart')}, ${t('needsInternet')}` : undefined}
            disabled={offline}
            onPress={() => router.push('/goals/new?suggested=emergency')}
            testID="goals-ef-start"
          />
        </Card>
      )}
      {active.length === 0 && achieved.length === 0 && !offline ? (
        <FirstGoal />
      ) : (
        <>
          <AnimatedRows gap={12}>{active.map((g) => row(g, true))}</AnimatedRows>
          <Button
            label={t('list.newGoal')}
            disabled={offline || !canAdd}
            onPress={newGoal}
            testID="new-goal"
          />
          {offline ? (
            <StatusText variant="footnote" color="text.3" text={t('needsInternet')} />
          ) : !canAdd ? (
            <Text variant="footnote" color="text.2">
              {t('list.limit')}
            </Text>
          ) : null}
        </>
      )}
      {achieved.length > 0 ? (
        <Button
          variant="text"
          label={`${t('list.achieved')} (${achieved.length})`}
          accessibilityState={{ expanded: showAchieved }}
          onPress={onToggleAchieved}
          testID="goals-achieved-toggle"
        />
      ) : null}
    </View>
  );
}

/**
 * No custom goals yet (interaction-pass GL2): the goal tiles in place of a paragraph, and no New goal
 * button: "Something else" does its job (owner, 2026-12-23). Neutral: no price, brand or amount on a
 * tile. The emergency fund has its own card above.
 */
function FirstGoal() {
  const { t } = useTranslation(GOALS);
  return (
    <View style={styles.first}>
      {/* Small: the tiles below have their own pictures. */}
      <ArtObject source={emptyArt.goals} size="tile" />
      <Text variant="title3" accessibilityRole="header" style={styles.center}>
        {t('list.emptyTitle')}
      </Text>
      <Text variant="body" color="text.2" style={styles.center}>
        {t('edit.tiles')}
      </Text>
      <View style={styles.tiles}>
        {CUSTOM_TILES.map((tile) => (
          <Card
            key={tile}
            variant="outlined"
            accessibilityLabel={t(`tiles.${tile}`)}
            onPress={() => router.push(`/goals/new?tile=${tile}`)}
            style={styles.tile}
            testID={`goal-start-${tile}`}
          >
            <ArtObject source={goalArt[tile]} size="tile" />
            <Text variant="callout" style={styles.center}>
              {t(`tiles.${tile}`)}
            </Text>
          </Card>
        ))}
      </View>
    </View>
  );
}

/** Between two goals. */
const GAP = 12;

const styles = StyleSheet.create({
  achieved: { gap: 4 },
  fill: { flex: 1 },
  // The list scrolls instead of the Screen, with the Screen's own padding and gap.
  screen: { padding: 0 },
  content: { flexGrow: 1, padding: 16 },
  top: { gap: 24 },
  beforeRows: { marginBottom: GAP },
  section: { gap: GAP },
  first: { alignItems: 'center', gap: 12, paddingVertical: 24 },
  center: { textAlign: 'center' },
  // Three to a row; fewer when large text needs the room.
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignSelf: 'stretch' },
  tile: { flexGrow: 1, flexBasis: '30%', minWidth: 96, alignItems: 'center', gap: 8, padding: 12 },
});

/** PRD §7.2: the start card shows the suggested target, as P-GoalEdit's suggested mode words it. */
function SuggestedTarget() {
  const { t } = useTranslation(GOALS);
  const labels = useGoalLabels();
  const { state } = useSuggestedAssessment();
  if (state.kind !== 'ready') return null;
  if (!state.data) {
    return (
      <Text variant="body" color="text.2">
        {t('edit.oneMonth')}
      </Text>
    );
  }
  const reach = reachLine(t, labels, state.data);
  return (
    <>
      {reach ? (
        <Text variant="headline" accessibilityLabel={reach.a11y}>
          {reach.text}
        </Text>
      ) : null}
      {/* D4 (PRD §7.7): on any provisional result, with or without a target line. */}
      {state.data.provisional ? <SuggestionChip testID="goals-ef-provisional" /> : null}
    </>
  );
}
