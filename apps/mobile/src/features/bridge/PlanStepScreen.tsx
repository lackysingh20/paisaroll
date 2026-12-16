/**
 * `/plan/inputs/[step]` (PRD §4.7): one quiz step, pre-filled from P-PlanInputs' working copy. Done
 * keeps the change in the working copy (nothing is saved until Save on the list); Back drops it.
 * Done stays disabled until the step is complete, as in the quiz.
 */
import { Button, Screen, Text } from '@paisaroll/ui';
import { Redirect, router } from 'expo-router';
import { useCallback, useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { HOME } from '@/features/home/strings';
import {
  isStepComplete,
  type QuizDraftAnswers,
  type QuizStep,
} from '@/features/quiz/model/answers';
import { Step1, Step2, Step3, Step4, Step5, type StepProps } from '@/features/quiz/steps';
import { QUIZ } from '@/features/quiz/strings';
import { Heading } from '@/features/quiz/ui/Heading';

import { planEdit, usePlanEdit } from './plan-edit';

const BODIES: Record<QuizStep, ComponentType<StepProps>> = {
  1: Step1,
  2: Step2,
  3: Step3,
  4: Step4,
  5: Step5,
};
const TITLE_KEYS = {
  1: 'step1.title',
  2: 'step2.title',
  3: 'step3.title',
  4: 'step4.title',
  5: 'step5.title',
} as const;
const WHY_KEYS = {
  1: 'step1.why',
  2: 'step2.why',
  3: 'step3.why',
  4: 'step4.why',
  5: 'step5.why',
} as const;

function back() {
  if (router.canGoBack()) router.back();
  else router.replace('/plan/inputs');
}

export function PlanStepScreen({ step }: { step: QuizStep }) {
  const edit = usePlanEdit();
  // Opened without the list (a deep link): go to the list, which loads the saved answers.
  if (!edit) return <Redirect href="/plan/inputs" />;
  return <StepEditor step={step} initial={edit.answers} />;
}

function StepEditor({ step, initial }: { step: QuizStep; initial: QuizDraftAnswers }) {
  const { t } = useTranslation(HOME);
  const { t: tq } = useTranslation(QUIZ);
  const [answers, setAnswers] = useState(initial);
  const setAnswer = useCallback<StepProps['setAnswer']>(
    (key, value) => setAnswers((prev) => ({ ...prev, [key]: value })),
    [],
  );
  const Body = BODIES[step];
  const complete = isStepComplete(step, answers);

  return (
    <Screen key={step} testID={`plan-step-${step}`}>
      <View style={styles.header}>
        <Button label={t('inputs.back')} variant="text" onPress={back} testID="plan-step-back" />
      </View>
      <View style={styles.intro}>
        <Heading text={tq(TITLE_KEYS[step])} />
        <Text variant="body" color="text.2">
          {tq(WHY_KEYS[step])}
        </Text>
      </View>
      <Body answers={answers} setAnswer={setAnswer} />
      <View style={styles.footer}>
        {!complete && (
          <Text variant="footnote" color="text.2">
            {tq('nextDisabledReason')}
          </Text>
        )}
        <Button
          label={t('inputs.done')}
          disabled={!complete}
          onPress={() => {
            planEdit.setAnswers(answers);
            back();
          }}
          testID="plan-step-done"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', marginHorizontal: -8 },
  intro: { gap: 8 },
  footer: { gap: 8, marginTop: 8 },
});
