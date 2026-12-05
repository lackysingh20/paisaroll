import { useTranslation } from 'react-i18next';

import { TabPlaceholder } from '@/core/shell/TabPlaceholder';
import { SHELL } from '@/core/strings';

export default function YouTab() {
  const { t } = useTranslation(SHELL);
  return (
    <TabPlaceholder
      title={t('tabs.you')}
      emptyTitle={t('you.emptyTitle')}
      emptyBody={t('you.emptyBody')}
    />
  );
}
