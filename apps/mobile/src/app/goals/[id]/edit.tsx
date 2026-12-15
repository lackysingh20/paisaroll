import { useLocalSearchParams } from 'expo-router';

import { GoalEditScreen } from '@/features/goals/GoalEditScreen';

export default function EditGoal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GoalEditScreen id={id} />;
}
