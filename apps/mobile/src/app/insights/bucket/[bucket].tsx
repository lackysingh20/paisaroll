import { Redirect, useLocalSearchParams } from 'expo-router';

import { BucketScreen } from '@/features/insights/BucketScreen';
import { BUCKETS, type Bucket } from '@/features/insights/model/insights';

export default function InsightsBucket() {
  const { bucket } = useLocalSearchParams<{ bucket: string }>();
  if (!BUCKETS.includes(bucket as Bucket)) return <Redirect href="/spends?view=insights" />;
  return <BucketScreen bucket={bucket as Bucket} />;
}
