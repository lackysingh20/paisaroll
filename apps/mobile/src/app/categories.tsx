import { useLocalSearchParams } from 'expo-router';

import { CategoryMapScreen } from '@/features/insights/CategoryMapScreen';
import { CATEGORIES, type Category } from '@/features/insights/model/insights';

export default function Categories() {
  const { category } = useLocalSearchParams<{ category?: string }>();
  const focus = CATEGORIES.includes(category as Category) ? (category as Category) : undefined;
  return <CategoryMapScreen focus={focus} />;
}
