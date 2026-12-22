/**
 * I09 invite sheet (notifications.md I09; journeys J7 step 9; conflict-log 90): after the first peak
 * moment (level-up or monthly read), once per account. Showing it records the `invite_prompt`
 * moment, which is what Home's invite card waits for (journeys §4 row 6).
 *
 * A peak screen calls `offer(next)` from its Done and renders `sheet`: `next` runs at once when the
 * sheet isn't due, else after "Not now". PROPOSED: when the account's moments haven't loaded
 * (offline), the sheet isn't shown, so a later peak still can.
 */
import { COIN_RULES } from '@paisaroll/engine';
import { BottomSheet, Button, Text } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { unwrap } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry';
import { markInviteCardSeen } from '@/features/home/model/prompts';
import { useRemote } from '@/features/spends/data/remote';

import { YOU } from './strings';

const MOMENT = 'invite_prompt';

export function useInviteSheet(trigger: 'level_up' | 'monthly_read'): {
  offer: (next: () => void) => void;
  sheet: ReactNode;
} {
  const { t } = useTranslation(YOU);
  const { api, userId } = useSession();
  const moments = useRemote('invite:moments', (c) => unwrap(c.GET('/me/moments'))).state;
  /** What to do after "Not now"; set while the sheet is open. */
  const [next, setNext] = useState<{ run: () => void } | null>(null);
  /** Runs once the sheet has left the screen. */
  const after = useRef<(() => void) | null>(null);
  const due = moments.kind === 'ready' && !moments.data.seen.includes(MOMENT);

  function offer(run: () => void) {
    if (!due) return run();
    setNext({ run });
    track('referral_prompt_shown', { trigger });
    void api.PUT('/me/moments/{moment}', { params: { path: { moment: MOMENT } } }).catch(() => {});
  }

  function notNow() {
    after.current = next?.run ?? null;
    setNext(null);
  }

  function invite() {
    // Home's card is for a dismissed sheet only (journeys §4 row 6).
    if (userId) markInviteCardSeen(userId);
    after.current = () => router.replace({ pathname: '/invite', params: { from: trigger } });
    setNext(null);
  }

  const sheet = (
    <BottomSheet
      visible={next !== null}
      onClose={notNow}
      onClosed={() => after.current?.()}
      testID="invite-sheet"
    >
      <Text variant="title2" accessibilityRole="header">
        {t('invite.sheet.title')}
      </Text>
      <Text variant="body">{t('invite.sheet.body', { coins: COIN_RULES.referral.coins })}</Text>
      <Text variant="footnote" color="text.2">
        {t('invite.coinsNote')}
      </Text>
      <Button label={t('invite.sheet.invite')} onPress={invite} testID="invite-sheet-invite" />
      <Button
        variant="secondary"
        label={t('invite.sheet.notNow')}
        onPress={notNow}
        testID="invite-sheet-not-now"
      />
    </BottomSheet>
  );
  return { offer, sheet };
}
