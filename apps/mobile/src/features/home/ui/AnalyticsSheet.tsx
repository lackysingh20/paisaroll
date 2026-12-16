/**
 * P-AnalyticsCard (PRD §5.6; consents.md §4.3, Proposed — legal sign-off): "Help us improve
 * PaisaRoll?", shown once after setup. Allow records the `analytics` consent and starts PostHog; Not
 * now records nothing. Neither choice is pre-selected, and both look the same (consents.md §1 rule 4).
 */
import { Button, Text } from '@paisaroll/ui';
import { useTranslation } from 'react-i18next';

import { BottomSheet } from '@/features/reveal/ui/BottomSheet';

import { HOME } from '../strings';

export interface AnalyticsSheetProps {
  visible: boolean;
  busy: boolean;
  onAllow: () => void;
  onNotNow: () => void;
}

export function AnalyticsSheet({ visible, busy, onAllow, onNotNow }: AnalyticsSheetProps) {
  const { t } = useTranslation(HOME);
  return (
    <BottomSheet visible={visible} onClose={onNotNow} testID="home-analytics-sheet">
      <Text variant="title2" accessibilityRole="header">
        {t('analytics.title')}
      </Text>
      <Text variant="body">{t('analytics.body')}</Text>
      <Text variant="body" color="text.2">
        {t('analytics.later')}
      </Text>
      <Button
        variant="secondary"
        label={t('analytics.allow')}
        onPress={onAllow}
        disabled={busy}
        testID="home-analytics-allow"
      />
      <Button
        variant="secondary"
        label={t('analytics.notNow')}
        onPress={onNotNow}
        disabled={busy}
        testID="home-analytics-not-now"
      />
    </BottomSheet>
  );
}
