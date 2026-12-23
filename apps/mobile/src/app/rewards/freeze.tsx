import { useLocalSearchParams } from 'expo-router';

import { FreezeSheet } from '@/features/rewards/FreezeSheet';

export default function Freeze() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  // events.md §4.6 `freeze_offer_viewed.from`: anything else is the Rewards default.
  return <FreezeSheet from={from === 'checkin' || from === 'home_card' ? from : 'rewards'} />;
}
