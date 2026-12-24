/**
 * P-FreezeSheet (PRD §9.5 rule 7; components.md §13 ConfirmSheet, standard variant): "Use 50 coins
 * for a streak freeze?" Coins only, never money; at most 2 held. A block known from the last read
 * (2 held, too few coins, offline) shows before any call; the server's 409s show the same words.
 * One idempotency key per sheet, reused on retries. No haptic (components.md §13).
 */
import { FREEZE } from '@paisaroll/engine';
import {
  Button,
  Text,
  Disclaimer,
  BottomSheet,
  showToast,
  useSheetExit,
  StatusText,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { unwrap } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry';
import { errorCode, newIdempotencyKey } from '@/features/spends/data/remote';

import { useRewards } from './data/rewards';
import { freezeBlock } from './model/rewards';
import { REWARDS } from './strings';

/** API error code → `freeze_purchase_failed.reason` (events.md §4.6). Other failures aren't a block. */
const FAILED_REASON: Partial<Record<string, 'max_held' | 'insufficient_coins' | 'offline'>> = {
  max_freezes_held: 'max_held',
  insufficient_coins: 'insufficient_coins',
  network: 'offline',
};

export function FreezeSheet({ from = 'rewards' }: { from?: 'checkin' | 'rewards' | 'home_card' }) {
  const { t } = useTranslation(REWARDS);
  const exit = useSheetExit();
  const close = () => exit.leave(() => router.back());
  const { api } = useSession();
  const { state, set, refresh } = useRewards();
  const key = useRef(newIdempotencyKey());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    track('freeze_offer_viewed', { from });
  }, [from]);

  const data = state.kind === 'ready' ? state.data : null;
  const offline = state.kind === 'offline' || (state.kind === 'ready' && state.offline);
  const block = data ? freezeBlock(data.streak.freezesHeld, data.coins.balance) : null;
  const need = (balance: number) => t('freeze.need', { cost: FREEZE.costCoins, balance });
  const known =
    block?.kind === 'maxHeld'
      ? t('freeze.maxHeld', { count: block.max })
      : block?.kind === 'needMore' && data
        ? need(data.coins.balance)
        : offline
          ? t('needsInternet')
          : state.kind === 'error'
            ? t('error')
            : null;
  const message = problem ?? known;

  async function buy() {
    setBusy(true);
    setProblem(null);
    try {
      const res = await unwrap(
        api.POST('/streak/freezes', {
          params: { header: { 'idempotency-key': key.current } },
        }),
      );
      if (data) set({ ...data, streak: { ...data.streak, ...res.streak }, coins: res.coins });
      showToast(t('freeze.bought', { count: res.streak.freezesHeld }));
      close();
    } catch (e) {
      const code = errorCode(e);
      const reason = FAILED_REASON[code];
      if (reason) track('freeze_purchase_failed', { reason });
      setProblem(
        code === 'network'
          ? t('needsInternet')
          : code === 'max_freezes_held'
            ? t('freeze.maxHeld', { count: FREEZE.maxHeld })
            : code === 'insufficient_coins'
              ? need(data?.coins.balance ?? 0)
              : t('error'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet
      visible={exit.visible}
      onClose={close}
      onClosed={exit.onClosed}
      testID="rewards-freeze-sheet"
    >
      <Text variant="title2" accessibilityRole="header">
        {t('freeze.title', { count: FREEZE.costCoins })}
      </Text>
      <Text variant="body">{t('freeze.body')}</Text>
      {message ? <StatusText tone="error" text={message} /> : null}
      {state.kind === 'error' ? (
        <Button
          variant="secondary"
          label={t('retry')}
          onPress={refresh}
          testID="rewards-freeze-retry"
        />
      ) : null}
      <Button
        label={t('freeze.confirm', { count: FREEZE.costCoins })}
        disabled={busy || known !== null || data === null}
        onPress={() => void buy()}
        testID="rewards-freeze-confirm"
      />
      <Button
        variant="text"
        label={t('freeze.cancel')}
        onPress={close}
        testID="rewards-freeze-cancel"
      />
      <Disclaimer text={t('disclaimer')} />
    </BottomSheet>
  );
}
