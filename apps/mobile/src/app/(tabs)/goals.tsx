import { useTranslation } from 'react-i18next';

import { TabPlaceholder } from '@/core/shell/TabPlaceholder';
import { SHELL } from '@/core/strings';

export default function GoalsTab() {
  const { t } = useTranslation(SHELL);
  return (
    <TabPlaceholder
      title={t('tabs.goals')}
      emptyTitle={t('goals.emptyTitle')}
      emptyBody={t('goals.emptyBody')}
    />
  );
}
