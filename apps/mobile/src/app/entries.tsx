import { useLocalSearchParams } from 'expo-router';

import { EntryListScreen } from '@/features/spends/EntryListScreen';

export default function Entries() {
  const { cycle, category } = useLocalSearchParams<{ cycle?: string; category?: string }>();
  return <EntryListScreen cycleStart={cycle} category={category} />;
}
