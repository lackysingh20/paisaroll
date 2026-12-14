/**
 * P-Welcome (PRD §4.2): launch with no session after the intro was seen. Brand, one-line promise and
 * the three ways in. The logo art isn't delivered yet (the splash icon is a placeholder circle), so the
 * brand shows as a live-text wordmark. The banner variants (logged out on another phone, account
 * deleted, session expired) wait for the session to report why it ended (Request to WS3).
 */
import { Button, Screen, Text } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, findNodeHandle, StyleSheet, View } from 'react-native';

import { useSession } from '@/core/session/SessionProvider';
import { countFunnelStep } from '@/features/quiz/model/funnel';
import { Heading, type HeadingRef } from '@/features/quiz/ui/Heading';

import { INTRO } from './strings';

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
          onPress={() => router.push('/phone')}
          testID="welcome-login"
        />
        <Button
          label={t('doItLater')}
          variant="text"
          onPress={() => {
            countFunnelStep(api, 'quiz_skipped');
            router.push('/phone');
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
