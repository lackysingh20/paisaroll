import { useLocalSearchParams } from 'expo-router';

import { PlanStepScreen } from '@/features/bridge/PlanStepScreen';
import type { QuizStep } from '@/features/quiz/model/answers';

export default function PlanInputsStep() {
  const { step } = useLocalSearchParams<{ step: string }>();
  const n = Number(step);
  return <PlanStepScreen step={(n >= 1 && n <= 5 ? n : 1) as QuizStep} />;
}
