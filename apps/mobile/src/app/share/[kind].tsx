import { useLocalSearchParams } from 'expo-router';

import { ShareScreen } from '@/features/insights/ShareScreen';

export default function ShareCardRoute() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  return <ShareScreen kind={kind} />;
}
