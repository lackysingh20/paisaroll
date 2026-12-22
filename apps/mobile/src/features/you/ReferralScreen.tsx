/**
 * P-Referral (PRD §9.8; screens.md `/invite`): the user's code, how it works, Share on WhatsApp and
 * the system share sheet with the `https://paisaroll.com/r/{CODE}` link, and invite counts by
 * status: no names or numbers and no ranking (R5). Sharing and Copy work offline from the saved
 * copy. Copy uses expo-clipboard (ADR 0801).
 */
import { Loaded, Button, Card, haptic, SkeletonBlock, Text, showToast } from '@paisaroll/ui';
import { setStringAsync } from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Share, StyleSheet, View } from 'react-native';

import { track } from '@/core/telemetry';

import { useReferrals, type Referrals } from './data/account';
import { spellOut } from './model/rules';
import { YOU } from './strings';
import { InfoRow, SectionHeader } from './ui/rows';
import { SubScreen } from './ui/SubScreen';

/** PRD §9.8: up to 5 rewarded friends a calendar month. */
const MONTHLY_CAP = 5;

const STATUSES = ['joined', 'finishingSetup', 'rewarded', 'notEligible'] as const;

export function ReferralScreen() {
  const { t } = useTranslation(YOU);
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { state, refresh } = useReferrals();

  useFocusEffect(
    useCallback(() => track('referral_screen_viewed', { from: from ?? 'link' }), [from]),
  );

  return (
    <SubScreen title={t('invite.title')} testID="invite-screen">
      <Loaded skeleton={state.kind === 'loading' ? <SkeletonBlock height={200} /> : null}>
        {state.kind === 'offline' || state.kind === 'error' ? (
          <>
            <Text variant="body">{t(state.kind === 'offline' ? 'offlineNoCopy' : 'error')}</Text>
            <Button
              variant="secondary"
              label={t('retry')}
              onPress={refresh}
              testID="invite-retry"
            />
          </>
        ) : null}
        {state.kind === 'ready' ? <Invite data={state.data} offline={state.offline} /> : null}
      </Loaded>
    </SubScreen>
  );
}

function Invite({ data, offline }: { data: Referrals; offline: boolean }) {
  const { t } = useTranslation(YOU);
  const message = t('invite.shareMessage', { link: data.link });

  async function shareSystem() {
    try {
      const result = await Share.share({ message });
      if (result.action === Share.sharedAction)
        track('referral_link_shared', { channel: 'system' });
    } catch {
      haptic('error');
    }
  }

  function shareWhatsapp() {
    track('referral_link_shared', { channel: 'whatsapp' });
    Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`).catch(() => {
      haptic('error');
      void shareSystem();
    });
  }

  async function copyCode() {
    try {
      await setStringAsync(data.code);
      showToast(t('invite.copied'));
      track('referral_link_shared', { channel: 'copy' });
    } catch {
      haptic('error');
    }
  }

  const hasInvites = STATUSES.some((s) => data.counts[s] > 0);

  return (
    <>
      <Card>
        <View style={styles.code}>
          <Text variant="subhead" color="text.2">
            {t('invite.codeLabel')}
          </Text>
          <Text
            variant="title1"
            accessibilityLabel={t('invite.codeA11y', { spelled: spellOut(data.code) })}
            style={styles.codeText}
            selectable
            testID="invite-code"
          >
            {data.code}
          </Text>
          <Button
            variant="text"
            label={t('invite.copy')}
            accessibilityLabel={t('invite.copyA11y')}
            onPress={() => void copyCode()}
            testID="invite-copy"
          />
        </View>
      </Card>
      <Text variant="body">{t('invite.how', { coins: data.rewardCoins })}</Text>
      {data.rewardedThisMonth >= MONTHLY_CAP ? (
        <Text variant="body" color="text.2" testID="invite-cap-reached">
          {t('invite.capReached')}
        </Text>
      ) : null}
      <Button
        label={t('invite.shareWhatsapp')}
        onPress={shareWhatsapp}
        testID="invite-share-whatsapp"
      />
      <Button
        variant="secondary"
        label={t('invite.share')}
        onPress={() => void shareSystem()}
        testID="invite-share"
      />
      <SectionHeader title={t('invite.statusHeader')} />
      {offline ? (
        <Text variant="body" color="text.2" accessibilityLiveRegion="polite">
          {t('offlineSaved')}
        </Text>
      ) : null}
      {hasInvites ? (
        <View testID="invite-status">
          {STATUSES.map((s) => (
            <InfoRow
              key={s}
              label={t(`invite.status.${s}`)}
              value={String(data.counts[s])}
              testID={`invite-status-${s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`}
            />
          ))}
        </View>
      ) : (
        <Text variant="body" color="text.2" testID="invite-empty">
          {t('invite.empty')}
        </Text>
      )}
      <Text variant="footnote" color="text.2">
        {t('invite.coinsNote')}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  code: { gap: 4, alignItems: 'center' },
  codeText: { letterSpacing: 2, fontVariant: ['tabular-nums'] },
});
