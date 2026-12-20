import { useLocalSearchParams } from 'expo-router';

import { SpendsScreen } from '@/features/spends/SpendsScreen';

/** `/spends?view=insights` opens the Insights segment (P-Insights; Home's insight card). */
export default function SpendsTab() {
  const { view } = useLocalSearchParams<{ view?: string }>();
  const initial = view === 'insights' ? 'insights' : 'activity';
  return <SpendsScreen key={initial} initialView={initial} />;
}
