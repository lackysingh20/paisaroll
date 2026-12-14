import { Redirect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { TabPlaceholder } from '@/core/shell/TabPlaceholder';
import { SHELL } from '@/core/strings';
import { useLaunchTarget } from '@/features/home/launch';

export default function HomeTab() {
  const { t } = useTranslation(SHELL);
  const target = useLaunchTarget();
  if (target === 'pending') return null;
  if (target) return <Redirect href={target} />;
  // Signed in: P-Home arrives in WS-7 M2.
  return (
    <TabPlaceholder
      title={t('tabs.home')}
      emptyTitle={t('home.emptyTitle')}
      emptyBody={t('home.emptyBody')}
    />
  );
}
