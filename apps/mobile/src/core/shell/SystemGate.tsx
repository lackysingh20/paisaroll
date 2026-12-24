/**
 * P-SystemGate (PRD §12.1; screens.md): "Update PaisaRoll to keep going" with the store link, or
 * the maintenance pause with Retry. Rendered by the root layout in place of every route, so
 * nothing (not even Android's back button) gets past it.
 */
import { EmptyState, Screen, useAnnounce } from '@paisaroll/ui';
import { nativeApplicationVersion } from 'expo-application';
import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { useAppConfig } from '@/core/config';
import { useSession } from '@/core/session/SessionProvider';
import { SHELL } from '@/core/strings';
import { track } from '@/core/telemetry';
import { emptyArt } from '@/features/art/sources';

import { storeUrl, systemGate, type GateKind } from './system-gate';

export interface SystemGateProps {
  kind: GateKind;
  /** The store page to update from; null when it isn't known (no button then). */
  url: string | null;
  onRetry: () => void;
}

export function SystemGate({ kind, url, onRetry }: SystemGateProps) {
  const { t } = useTranslation(SHELL);
  const update = kind === 'update';
  const title = update ? t('gate.updateTitle') : t('gate.pausedTitle');
  // It takes the screen over with no navigation, so nothing else says so (WCAG 4.1.3).
  useAnnounce(title);
  const action = update
    ? url
      ? {
          label: t('gate.update'),
          onPress: () => void Linking.openURL(url),
          testID: 'system-gate-update',
        }
      : undefined
    : { label: t('gate.retry'), onPress: onRetry, testID: 'system-gate-retry' };
  return (
    <Screen>
      <View style={styles.center} accessibilityLiveRegion="polite" testID="system-gate">
        <EmptyState
          // PROPOSED: the toolbox for both; nothing in the set is made for an update or a pause.
          art={emptyArt.error}
          title={title}
          body={update ? t('gate.updateBody') : t('gate.pausedBody')}
          action={action}
        />
      </View>
    </Screen>
  );
}

/**
 * Shows its children unless the config (fetched, or cached from an earlier launch) blocks this
 * version or pauses the app; then only the gate. Retry fetches the config again.
 */
export function SystemGateBoundary({ children }: { children: ReactNode }) {
  const { config, refresh } = useAppConfig();
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const kind = systemGate(config, platform, nativeApplicationVersion ?? '0.0.0');
  const { status } = useSession();
  useEffect(() => {
    if (!kind || status !== 'signedIn') return;
    // After TelemetryProvider's own effect: a cached config can show the gate in the same render
    // that starts analytics.
    const id = setTimeout(() =>
      track('system_gate_shown', { kind: kind === 'update' ? 'force_update' : 'maintenance' }),
    );
    return () => clearTimeout(id);
  }, [kind, status]);
  if (!kind) return children;
  return (
    <SystemGate
      kind={kind}
      url={storeUrl(config, platform)}
      onRetry={() => void refresh().catch(() => undefined)}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center' },
});
