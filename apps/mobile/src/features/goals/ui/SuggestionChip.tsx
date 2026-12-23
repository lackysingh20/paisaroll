/**
 * The Provisional chip on an emergency-fund suggestion built on a provisional result (PRD §7.7).
 * Like the chip on P-Plan and P-Level, it opens the Not sure answers (journeys J3 step 5).
 */
import { ProvisionalChip } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { REVEAL } from '@/features/reveal/strings';

export function SuggestionChip({ testID }: { testID: string }) {
  const { t } = useTranslation(REVEAL);
  return (
    <ProvisionalChip
      label={t('identity.provisional')}
      hint={t('identity.provisionalHint')}
      onPress={() => router.push('/plan/inputs?open=unknown')}
      testID={testID}
    />
  );
}
