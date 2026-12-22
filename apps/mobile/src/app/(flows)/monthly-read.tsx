import { useLocalSearchParams } from 'expo-router';

import { MonthlyReadScreen } from '@/features/insights/MonthlyReadScreen';

export default function MonthlyReadRoute() {
  const { cycle, from } = useLocalSearchParams<{ cycle?: string; from?: string }>();
  return <MonthlyReadScreen cycle={cycle} from={from} />;
}
