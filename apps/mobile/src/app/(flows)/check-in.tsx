import { useLocalSearchParams } from 'expo-router';

import { CheckInScreen } from '@/features/checkin/CheckInScreen';

export default function CheckInRoute() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return <CheckInScreen from={from} />;
}
