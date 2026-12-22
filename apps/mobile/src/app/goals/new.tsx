import { useLocalSearchParams } from 'expo-router';

import { GoalEditScreen } from '@/features/goals/GoalEditScreen';
import { CUSTOM_TILES } from '@/features/goals/model/goals';

export default function NewGoal() {
  const { suggested, tile } = useLocalSearchParams<{ suggested?: string; tile?: string }>();
  return (
    <GoalEditScreen
      suggested={suggested === 'emergency'}
      tile={CUSTOM_TILES.find((k) => k === tile)}
    />
  );
}
