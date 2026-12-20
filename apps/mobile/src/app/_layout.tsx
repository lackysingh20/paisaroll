import '@/core/strings';

import { ThemeProvider, useTheme } from '@paisaroll/ui';
import { Stack, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { captureInstallReferrer } from '@/core/auth/referral';
import { ConfigProvider } from '@/core/config';
import { OutboxProvider, type OutboxOptions } from '@/core/outbox';
import { applyStoredPrefs } from '@/core/prefs';
import { SessionProvider } from '@/core/session/SessionProvider';
import { useLeaveWhenSignedOut } from '@/core/session/useLeaveWhenSignedOut';
import { AppToastHost } from '@/core/shell/AppToastHost';
import { reportSyncStuck, startCrashReporting, TelemetryProvider } from '@/core/telemetry';
import { useScreenViews } from '@/core/telemetry/screens';
import { navigationTheme } from '@/core/theme/navigationTheme';
import { showCaughtUp } from '@/features/spends/caught-up';

// Crash reports from launch, before the first render (owner, 2026-12-10).
startCrashReporting();

const OUTBOX_OPTIONS: OutboxOptions = { onStuck: reportSyncStuck, onCaughtUp: showCaughtUp };

// A flow opened from a link still has the tabs underneath, so it presents as a modal and Close
// returns to Home.
export const unstable_settings = { anchor: '(tabs)' };

function AppNavigator() {
  const { scheme } = useTheme();
  useLeaveWhenSignedOut();
  useScreenViews();
  return (
    <NavigationThemeProvider value={navigationTheme(scheme)}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        {/* Full-screen flows sit above the tabs, so the tab bar is hidden (Plan §4). */}
        <Stack.Screen name="(flows)" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="(auth)" options={{ presentation: 'fullScreenModal' }} />
        {/* Sheets and the voice modal (screens.md §5). */}
        <Stack.Screen name="entry/new" options={{ presentation: 'formSheet' }} />
        <Stack.Screen name="entry/[id]" options={{ presentation: 'formSheet' }} />
        <Stack.Screen name="balance" options={{ presentation: 'formSheet' }} />
        <Stack.Screen name="cycles" options={{ presentation: 'formSheet' }} />
        <Stack.Screen name="voice" options={{ presentation: 'fullScreenModal' }} />
      </Stack>
      <AppToastHost />
    </NavigationThemeProvider>
  );
}

export default function RootLayout() {
  useEffect(() => {
    applyStoredPrefs();
    void captureInstallReferrer();
  }, []);
  return (
    <ThemeProvider>
      <SessionProvider>
        <ConfigProvider>
          <TelemetryProvider>
            <OutboxProvider options={OUTBOX_OPTIONS}>
              <AppNavigator />
            </OutboxProvider>
          </TelemetryProvider>
        </ConfigProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}
