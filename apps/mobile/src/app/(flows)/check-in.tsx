import { useTranslation } from 'react-i18next';

import { FlowPlaceholder } from '@/core/shell/FlowPlaceholder';
import { SHELL } from '@/core/strings';

export default function CheckInScreen() {
  const { t } = useTranslation(SHELL);
  return <FlowPlaceholder title={t('flows.checkIn')} />;
}
