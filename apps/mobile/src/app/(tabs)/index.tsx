import { useTranslation } from 'react-i18next';

import { TabPlaceholder } from '@/core/shell/TabPlaceholder';
import { SHELL } from '@/core/strings';

export default function HomeTab() {
  const { t } = useTranslation(SHELL);
  return (
    <TabPlaceholder
      title={t('tabs.home')}
      emptyTitle={t('home.emptyTitle')}
      emptyBody={t('home.emptyBody')}
    />
  );
}
