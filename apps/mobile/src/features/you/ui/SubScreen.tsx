/**
 * The frame every pushed You screen shares: a header with the title and Back, the content in a
 * scrolling Screen, and the toast host last so it sits above the content.
 */
import { Button, Screen, Text } from '@paisaroll/ui';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ApiError } from '@/core/api';
import { FocusedToastHost } from '@/features/spends/ui/Toast';

import { isOffline } from '../data/account';
import { YOU } from '../strings';

export function SubScreen({
  title,
  testID,
  children,
  overlay,
}: {
  title: string;
  /** The screen's root testID; Back is `{testID}-back`. */
  testID: string;
  children: ReactNode;
  /** Sheets, rendered outside the scroll view. */
  overlay?: ReactNode;
}) {
  const { t } = useTranslation(YOU);
  return (
    <View style={styles.fill}>
      <Screen scroll edges={['top', 'left', 'right', 'bottom']} testID={testID}>
        <View style={styles.header}>
          <Text variant="title2" accessibilityRole="header" style={styles.flex}>
            {title}
          </Text>
          <Button
            variant="text"
            label={t('back')}
            onPress={() => router.back()}
            testID={`${testID}-back`}
          />
        </View>
        {children}
      </Screen>
      {overlay}
      <FocusedToastHost />
    </View>
  );
}

/** A failed write's message: offline, the server's kind text (api.md rule 4), or ours. */
export function useWriteError() {
  const { t } = useTranslation(YOU);
  return (e: unknown): string =>
    isOffline(e) ? t('offlineAction') : e instanceof ApiError && e.message ? e.message : t('error');
}

/** A message in a polite live region, so screen readers announce it. */
export function Problem({ text, testID }: { text: string | null; testID?: string }) {
  if (!text) return null;
  return (
    <Text variant="body" color="error" accessibilityLiveRegion="polite" testID={testID}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
