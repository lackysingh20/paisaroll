import { useLocalSearchParams } from 'expo-router';

import { EntryScreen } from '@/features/spends/EntryScreen';

export default function EditEntry() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EntryScreen id={id} />;
}
