import { Button, EmptyState, Screen } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { SHELL } from '@/core/strings';

/** Placeholder for a full-screen flow (no tab bar). WS7 owns the real screens. */
export function FlowPlaceholder({ title }: { title: string }) {
  const { t } = useTranslation(SHELL);
  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <EmptyState title={title} body={t('flows.stubBody')} />
      <Button
        label={t('common.close')}
        variant="secondary"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
    </Screen>
  );
}
