import { useLocalSearchParams } from 'expo-router';

import { EntryScreen } from '@/features/spends/EntryScreen';

export default function NewEntry() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  return <EntryScreen type={type === 'income' || type === 'investment' ? type : 'expense'} />;
}
