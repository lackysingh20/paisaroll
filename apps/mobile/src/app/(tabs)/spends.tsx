import { useTranslation } from 'react-i18next';

import { TabPlaceholder } from '@/core/shell/TabPlaceholder';
import { SHELL } from '@/core/strings';

export default function SpendsTab() {
  const { t } = useTranslation(SHELL);
  return (
    <TabPlaceholder
      title={t('tabs.spends')}
      emptyTitle={t('spends.emptyTitle')}
      emptyBody={t('spends.emptyBody')}
    />
  );
}
