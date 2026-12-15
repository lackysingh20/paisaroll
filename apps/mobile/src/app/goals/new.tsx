import { useLocalSearchParams } from 'expo-router';

import { GoalEditScreen } from '@/features/goals/GoalEditScreen';

export default function NewGoal() {
  const { suggested } = useLocalSearchParams<{ suggested?: string }>();
  return <GoalEditScreen suggested={suggested === 'emergency'} />;
}
