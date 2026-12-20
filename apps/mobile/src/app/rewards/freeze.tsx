import { useLocalSearchParams } from 'expo-router';

import { FreezeSheet } from '@/features/rewards/FreezeSheet';

export default function Freeze() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return <FreezeSheet from={from ?? 'rewards'} />;
}
