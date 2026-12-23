import { useLocalSearchParams } from 'expo-router';

import { EntryListScreen } from '@/features/spends/EntryListScreen';

export default function Entries() {
  const { cycle, category, bucket, day } = useLocalSearchParams<{
    cycle?: string;
    category?: string;
    /** One bucket's spends (PRD §6.11; P-Bucket's See entries, interaction-pass IN2). */
    bucket?: string;
    day?: string;
  }>();
  return <EntryListScreen cycleStart={cycle} category={category} bucket={bucket} day={day} />;
}
