import { useLocalSearchParams } from 'expo-router';

import { DepositScreen } from '@/features/goals/DepositScreen';

export default function GoalDeposit() {
  const { id, mode } = useLocalSearchParams<{ id: string; mode?: string }>();
  return <DepositScreen id={id} mode={mode === 'withdrawal' ? 'withdrawal' : 'deposit'} />;
}
