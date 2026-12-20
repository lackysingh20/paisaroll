import { useLocalSearchParams } from 'expo-router';

import { EntryListScreen } from '@/features/spends/EntryListScreen';

export default function Entries() {
  const { cycle, category, day } = useLocalSearchParams<{
    cycle?: string;
    category?: string;
    day?: string;
  }>();
  return <EntryListScreen cycleStart={cycle} category={category} day={day} />;
}
