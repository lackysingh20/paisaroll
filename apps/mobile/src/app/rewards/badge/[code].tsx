import { useLocalSearchParams } from 'expo-router';

import { BadgeSheet } from '@/features/rewards/BadgeSheet';

export default function Badge() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <BadgeSheet code={code} />;
}
