/**
 * P-Welcome (PRD §4.2): launch with no session after the intro was seen. Brand, one-line promise and
 * the three ways in. The logo art isn't delivered yet (the splash icon is a placeholder circle), so the
 * brand shows as a live-text wordmark. When the session ended somewhere other than a sign-out on this
 * phone, a banner says why (another phone, logged out, or when a deleted account will be erased) and
 * takes screen-reader focus.
 */
import { radii } from '@paisaroll/design-tokens';
import { ArtImage, Button, Card, Screen, Text, Heading, type HeadingRef } from '@paisaroll/ui';
import { router } from 'expo-router';
import { type Ref, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, findNodeHandle, StyleSheet, View } from 'react-native';

import { phoneHref } from '@/core/auth/phone-from';
import { useSession } from '@/core/session/SessionProvider';
import { welcomeTown } from '@/features/art/sources';
import { countFunnelStep } from '@/features/quiz/model/funnel';

import { deletionDateParts } from './model/deletionDate';
import { welcomeBanner, type WelcomeBanner } from './model/welcomeBanner';
import { INTRO } from './strings';

type MonthKey = `m${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;

const BANNER_IDS: Record<WelcomeBanner, string> = {
  deleted: 'welcome-deleted-banner',
  elsewhere: 'welcome-elsewhere-banner',
  loggedOut: 'welcome-logged-out-banner',
};

/** Why the session ended, when it wasn't a sign-out on this phone (PRD §4.2). */
function Banner({ kind, ref }: { kind: WelcomeBanner; ref: Ref<HeadingRef> }) {
  const { t } = useTranslation(INTRO);
  const { deletionScheduledFor, signedOutNoticeShown } = useSession();
  // Only to tell whether the date is this year.
  const [now] = useState(() => Date.now());
  // The deleted-account notice is shown once: the next launch doesn't restore it (WS3).
  const deletedShown = kind === 'deleted';
  useEffect(() => {
    if (deletedShown) signedOutNoticeShown();
  }, [deletedShown, signedOutNoticeShown]);
  let text: string;
  if (kind === 'deleted') {
    const parts = deletionScheduledFor ? deletionDateParts(deletionScheduledFor, now) : null;
    if (!parts) return null;
    const month = t(`welcome.months.${`m${parts.month}` as MonthKey}`);
    const date =
      parts.year === null
        ? t('welcome.dayMonth', { day: parts.day, month })
        : t('welcome.dayMonthYear', { day: parts.day, month, year: parts.year });
    text = t('welcome.deleted', { date });
  } else {
    text = t(kind === 'elsewhere' ? 'welcome.elsewhere' : 'welcome.loggedOut');
  }
  return (
    <Card variant="outlined" testID={BANNER_IDS[kind]}>
      <View ref={ref} accessible accessibilityLabel={text}>
        <Text variant="callout">{text}</Text>
      </View>
    </Card>
  );
}

export function WelcomeScreen() {
  const { t } = useTranslation(INTRO);
  const { api, signedOutReason, signedOutDetail, deletionScheduledFor } = useSession();
  const heading = useRef<HeadingRef>(null);
  const banner = useRef<HeadingRef>(null);
  const kind = welcomeBanner(signedOutReason, deletionScheduledFor, signedOutDetail);

  // Focus goes to the banner when there is one (accessibility.md §3.4, conflict-log 85), else to
  // the promise heading.
  useEffect(() => {
    const target = banner.current ?? heading.current;
    const node = target && findNodeHandle(target);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }, [kind]);

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} testID="welcome">
      {kind ? <Banner kind={kind} ref={banner} /> : null}
      <View style={styles.hero}>
        <Text variant="title1" color="primary">
          {t('welcome.brand')}
        </Text>
        <Heading ref={heading} variant="display" text={t('welcome.promise')} />
        {/* paisaroll.com's town, as decoration. PROPOSED: its place, under the promise. */}
        <View style={styles.town}>
          <ArtImage source={welcomeTown} aspectRatio={16 / 9} testID="art" />
        </View>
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
  town: { borderRadius: radii.xl, overflow: 'hidden' },
  footer: { gap: 12 },
});
