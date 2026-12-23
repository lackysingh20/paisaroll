import { useLocalSearchParams } from 'expo-router';

import { ShareScreen } from '@/features/insights/ShareScreen';
import { IdentityShareScreen } from '@/features/reveal/IdentityShareScreen';

export default function ShareCardRoute() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  if (kind === 'identity') return <IdentityShareScreen />;
  return <ShareScreen kind={kind} />;
}
