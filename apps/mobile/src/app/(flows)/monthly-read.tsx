import { useTranslation } from 'react-i18next';

import { FlowPlaceholder } from '@/core/shell/FlowPlaceholder';
import { SHELL } from '@/core/strings';

export default function MonthlyReadScreen() {
  const { t } = useTranslation(SHELL);
  return <FlowPlaceholder title={t('flows.monthlyRead')} />;
}
