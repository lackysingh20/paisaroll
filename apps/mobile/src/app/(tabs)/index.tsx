import { Redirect } from 'expo-router';

import { HomeScreen } from '@/features/home/HomeScreen';
import { useLaunchTarget } from '@/features/home/launch';

export default function HomeTab() {
  const target = useLaunchTarget();
  if (target === 'pending') return null;
  if (target) return <Redirect href={target} />;
  return <HomeScreen />;
}
