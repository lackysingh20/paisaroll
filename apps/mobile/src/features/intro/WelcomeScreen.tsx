/**
 * P-Welcome (PRD §4.2): launch with no session after the intro was seen. Brand, one-line promise and
 * the three ways in. The logo art isn't delivered yet (the splash icon is a placeholder circle), so the
 * brand shows as a live-text wordmark. After the account is deleted, a banner says when it will be
 * erased and how to keep it. The other banner variants (logged out on another phone, session
 * expired) are not built yet.
 */
import { Button, Card, Screen, Text, Heading, type HeadingRef } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, findNodeHandle, StyleSheet, View } from 'react-native';

import { phoneHref } from '@/core/auth/phone-from';
import { useSession } from '@/core/session/SessionProvider';
import { countFunnelStep } from '@/features/quiz/model/funnel';

import { deletionDateParts } from './model/deletionDate';
import { INTRO } from './strings';

type MonthKey = `m${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;

/** "Your account will be deleted on 30 Jan…", only after this phone deleted the account. */
function DeletedBanner() {
  const { t } = useTranslation(INTRO);
  const { signedOutReason, deletionScheduledFor, signedOutNoticeShown } = useSession();
  // Only to tell whether the date is this year.
  const [now] = useState(() => Date.now());
  const shown = signedOutReason === 'account_deleted' && !!deletionScheduledFor;
  // Shown once: the next launch doesn't restore it.
  useEffect(() => {
    if (shown) signedOutNoticeShown();
  }, [shown, signedOutNoticeShown]);
  if (!shown) return null;
  const parts = deletionDateParts(deletionScheduledFor, now);
  if (!parts) return null;
  const month = t(`welcome.months.${`m${parts.month}` as MonthKey}`);
  const date =
    parts.year === null
      ? t('welcome.dayMonth', { day: parts.day, month })
      : t('welcome.dayMonthYear', { day: parts.day, month, year: parts.year });
  return (
    <Card variant="outlined" testID="welcome-deleted-banner">
      <Text variant="callout">{t('welcome.deleted', { date })}</Text>
    </Card>
  );
}

export function WelcomeScreen() {
  const { t } = useTranslation(INTRO);
  const { api } = useSession();
  const heading = useRef<HeadingRef>(null);

  useEffect(() => {
    const node = heading.current && findNodeHandle(heading.current);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }, []);

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} testID="welcome">
      <DeletedBanner />
      <View style={styles.hero}>
        <Text variant="title1" color="primary">
          {t('welcome.brand')}
        </Text>
        <Heading ref={heading} variant="display" text={t('welcome.promise')} />
      </View>
      <View style={styles.footer}>
        <Button label={t('findLevel')} onPress={() => router.push('/quiz')} testID="welcome-find" />
        <Button
          label={t('haveAccount')}
          variant="secondary"
          onPress={() => router.push(phoneHref('login'))}
          testID="welcome-login"
        />
        <Button
          label={t('doItLater')}
          variant="text"
          onPress={() => {
            countFunnelStep(api, 'quiz_skipped');
            router.push(phoneHref('skip'));
          }}
          testID="welcome-later"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1, justifyContent: 'center', gap: 12, paddingVertical: 24 },
  footer: { gap: 12 },
});
