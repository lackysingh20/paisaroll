/**
 * Slide a custom goal's finish date month by month and see the monthly amount (interaction-pass.md
 * GD1). A preview until **Use this date**, which needs internet. − and + do the same without a drag.
 */
import { touchTarget } from '@paisaroll/design-tokens';
import { localDate, type LocalDate } from '@paisaroll/engine';
import {
  Button,
  Card,
  Slider,
  Text,
  haptic,
  showToast,
  StatusText,
  useReflow,
  useAnnounce,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { unwrap } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';
import { errorShownOf, useErrorShown, type ErrorShown } from '@/core/telemetry/screens';
import { errorCode } from '@/features/spends/data/remote';

import { addMonths, goalPlan, monthsAhead, SLIDE_MONTHS, type Goal } from '../model/goals';
import { GOALS } from '../strings';
import { useGoalLabels } from './labels';

export interface GoalDateCardProps {
  goal: Goal & { targetDate: string };
  today: LocalDate;
  offline: boolean;
  /** The server's goal after Use this date. */
  onSaved: (goal: Goal) => void;
}

export function GoalDateCard({ goal, today, offline, onSaved }: GoalDateCardProps) {
  const { t } = useTranslation(GOALS);
  const labels = useGoalLabels();
  const { api } = useSession();
  const saved = localDate(goal.targetDate);
  const savedMonths = monthsAhead(today, saved);
  const [months, setMonths] = useState(savedMonths);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<{ text: string; shown: ErrorShown } | null>(null);
  useErrorShown(problem?.shown ?? null);

  // From the saved date, so the day of the month stays and moving back gives that date again.
  const by = addMonths(saved, months - savedMonths);
  const moved = months !== savedMonths;
  const plan = goalPlan({ target: goal.targetPaise, saved: goal.savedPaise, today, by });
  const pace = labels.both((f) =>
    t('detail.pace', { monthly: f(plan.monthly), daily: f(plan.daily) }),
  );
  const date = labels.month(by, today);
  const spokenDate = labels.fullMonth(by, today);
  const reflow = useReflow();
  // The slider says its own new value; − and + are buttons, so the new date is said for them.
  const [stepped, setStepped] = useState(false);
  useAnnounce(stepped && moved ? `${spokenDate}. ${pace.a11y}` : null);

  function move(to: number, byButton: boolean) {
    setStepped(byButton);
    setProblem(null);
    setMonths(to);
  }

  async function use() {
    setSaving(true);
    setProblem(null);
    try {
      const params = { path: { id: goal.id } };
      const next = await unwrap(api.PATCH('/goals/{id}', { params, body: { targetDate: by } }));
      haptic('spendSaved');
      showToast(t('edit.updated'));
      onSaved(next);
    } catch (e) {
      setProblem({
        text: t(errorCode(e) === 'network' ? 'edit.offline' : 'error'),
        shown: errorShownOf(e),
      });
      haptic('error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card variant="outlined" style={styles.card}>
      <View style={[styles.row, reflow.row]} testID="goal-date-row">
        <Text variant="headline" style={reflow.main}>
          {t('date.title')}
        </Text>
        <Text variant="headline" accessibilityLabel={spokenDate} testID="goal-date-value">
          {date}
        </Text>
      </View>
      <View style={styles.row}>
        <Button
          variant="text"
          label="−"
          accessibilityLabel={t('date.earlier')}
          disabled={months <= 1}
          onPress={() => move(Math.min(months - 1, SLIDE_MONTHS), true)}
          style={styles.step}
          testID="goal-date-earlier"
        />
        <View style={styles.flex}>
          <Slider
            steps={SLIDE_MONTHS}
            index={Math.min(SLIDE_MONTHS, Math.max(1, months)) - 1}
            // A saved date past the end keeps its place: the end of the track is where it already is.
            onChange={(i) => {
              if (months <= SLIDE_MONTHS || i + 1 < SLIDE_MONTHS) move(i + 1, false);
            }}
            accessibilityLabel={t('date.title')}
            valueText={moved ? `${spokenDate}. ${pace.a11y}` : spokenDate}
            testID="goal-date-slider"
          />
        </View>
        <Button
          variant="text"
          label="+"
          accessibilityLabel={t('date.later')}
          disabled={months >= SLIDE_MONTHS}
          onPress={() => move(Math.max(months, 0) + 1, true)}
          style={styles.step}
          testID="goal-date-later"
        />
      </View>
      {moved ? (
        <>
          <Text
            variant="body"
            accessibilityLabel={pace.a11y}
            accessibilityLiveRegion="polite"
            style={styles.tabular}
            testID="goal-date-pace"
          >
            {pace.text}
          </Text>
          <Button
            variant="secondary"
            label={t('date.use')}
            disabled={offline || saving}
            onPress={use}
            testID="goal-date-use"
          />
        </>
      ) : (
        <Text variant="subhead" color="text.2">
          {t('date.hint')}
        </Text>
      )}
      {/* GD1: any date, including past 24 months, in the goal form (needs internet, as Edit). */}
      <Button
        variant="text"
        label={t('date.pick')}
        disabled={offline}
        onPress={() => router.push(`/goals/${goal.id}/edit`)}
        testID="goal-date-pick"
      />
      {problem ? <StatusText tone="error" text={problem.text} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  // Room for the track: 24 months need the width.
  step: { width: touchTarget, paddingHorizontal: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
});
