/**
 * P-Spends goal card (PRD §6.6 row 3): the emergency fund or the goal nearest its date, as
 * GoalProgress → P-GoalDetail, with Add money → P-Deposit (interaction-pass GL1). No active goal: a
 * "Set a goal" card → P-GoalEdit, which needs internet (PRD §7.7). Shows nothing while goals load or
 * when none could be read.
 */
import type { LocalDate } from '@paisaroll/engine';
import { Button, Card, Text } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import type { RemoteState } from '../data/remote';
import { useQueuedDeposits } from '@/features/goals/data/goals';
import { spendsGoal, type Goal } from '@/features/goals/model/goals';
import { GoalProgress } from '@/features/goals/ui/GoalProgress';
import { useGoalLabels } from '@/features/goals/ui/labels';

import { SPENDS } from '../strings';

export function GoalCard({ state, today }: { state: RemoteState<Goal[]>; today: LocalDate }) {
  const { t } = useTranslation(SPENDS);
  const labels = useGoalLabels();
  const queued = useQueuedDeposits();
  if (state.kind !== 'ready') return null;
  const goal = spendsGoal(state.data);
  if (goal) {
    return (
      <GoalProgress
        goal={goal}
        savedOf={labels.savedOf(goal, today)}
        queued={labels.queued(goal, queued)}
        onPress={() => router.push(`/goals/${goal.id}`)}
        addMoney={{
          onPress: () => router.push(`/goals/${goal.id}/deposit`),
          testID: 'spends-goal-add',
        }}
        testID="spends-goal-card"
      />
    );
  }
  return (
    <Card variant="outlined" style={styles.card}>
      <Text variant="body" color="text.2">
        {t('goalCard.setBody')}
      </Text>
      <Button
        variant="secondary"
        label={t('goalCard.setTitle')}
        accessibilityLabel={
          state.offline ? `${t('goalCard.setTitle')}, ${t('goalCard.needsInternet')}` : undefined
        }
        disabled={state.offline}
        onPress={() => router.push('/goals/new')}
        testID="spends-set-goal"
      />
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: 12 } });
