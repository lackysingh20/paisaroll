/**
 * P-NotifPrime (PRD §6.5; consents.md §4.2): "Want a 9pm nudge?" before the OS dialog, which
 * appears only after Turn on reminders. Both choices look the same (consents.md §1 rule 4).
 */
import { Button, Text } from '@paisaroll/ui';
import { useTranslation } from 'react-i18next';

import { BottomSheet } from '@/features/reveal/ui/BottomSheet';

import { HOME } from '../strings';

export interface RemindersSheetProps {
  visible: boolean;
  busy: boolean;
  onTurnOn: () => void;
  onNotNow: () => void;
}

export function RemindersSheet({ visible, busy, onTurnOn, onNotNow }: RemindersSheetProps) {
  const { t } = useTranslation(HOME);
  return (
    <BottomSheet visible={visible} onClose={onNotNow} testID="home-reminders-sheet">
      <Text variant="title2" accessibilityRole="header">
        {t('reminders.title')}
      </Text>
      <Text variant="body">{t('reminders.body')}</Text>
      <Button
        variant="secondary"
        label={t('reminders.turnOn')}
        onPress={onTurnOn}
        disabled={busy}
        testID="home-reminders-on"
      />
      <Button
        variant="secondary"
        label={t('reminders.notNow')}
        onPress={onNotNow}
        disabled={busy}
        testID="home-reminders-not-now"
      />
    </BottomSheet>
  );
}
