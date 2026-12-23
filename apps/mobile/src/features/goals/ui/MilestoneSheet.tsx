/** The in-app celebration of a goal milestone (PRD §7.6 rule 8): a sheet, no success haptic. */
import { BottomSheet, Button, Text, useSheetExit } from '@paisaroll/ui';
import { useTranslation } from 'react-i18next';

import { GOALS } from '../strings';

/** What a deposit crossed: the highest milestone, the coins it earned, and the goal's name. */
export type Saved = { milestone: number; coins: number; name: string };

export function MilestoneSheet({ saved, onClosed }: { saved: Saved | null; onClosed: () => void }) {
  const { t } = useTranslation(GOALS);
  const exit = useSheetExit();
  const close = () => exit.leave(onClosed);
  return (
    <BottomSheet
      visible={saved !== null && exit.visible}
      onClose={close}
      onClosed={exit.onClosed}
      testID="milestone-sheet"
    >
      {saved ? (
        <>
          <Text variant="title2" accessibilityRole="header">
            {saved.milestone >= 100
              ? t('milestone.didIt')
              : t('milestone.done', { percent: saved.milestone })}
          </Text>
          <Text variant="body">{saved.name}</Text>
          {saved.coins > 0 ? (
            <Text variant="headline" color="primary">
              {t('milestone.coins', { count: saved.coins })}
            </Text>
          ) : null}
        </>
      ) : null}
      <Button testID="milestone-ok" label={t('milestone.ok')} onPress={close} />
    </BottomSheet>
  );
}
