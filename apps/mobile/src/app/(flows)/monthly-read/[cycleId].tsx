import { Redirect, useLocalSearchParams } from 'expo-router';

/** `paisaroll://monthly-read/{cycleId}` (notifications.md N11): the id is the cycle's start date. */
export default function MonthlyReadLink() {
  const { cycleId } = useLocalSearchParams<{ cycleId: string }>();
  return (
    <Redirect href={{ pathname: '/monthly-read', params: { cycle: cycleId, from: 'push' } }} />
  );
}
