import { SHELL } from '@/core/strings';

import { LoadingLabel, ScreenInFront, ThemeProvider, useTheme } from '@paisaroll/ui';
import { Stack, ThemeProvider as NavigationThemeProvider, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { captureInstallReferrer } from '@/core/auth/referral';
import { ConfigProvider } from '@/core/config';
import { OutboxProvider, type OutboxOptions } from '@/core/outbox';
import { applyStoredPrefs } from '@/core/prefs';
import { useNotificationTaps } from '@/core/push/notification-taps';
import { usePushToken } from '@/core/push/push-token';
import { SessionProvider } from '@/core/session/SessionProvider';
import { useLeaveWhenSignedOut } from '@/core/session/useLeaveWhenSignedOut';
import { AppToastHost } from '@/core/shell/AppToastHost';
import { ReturnFocus } from '@/core/shell/ReturnFocus';
import { SystemGateBoundary } from '@/core/shell/SystemGate';
import { reportSyncStuck, startCrashReporting, TelemetryProvider } from '@/core/telemetry';
import { useReceivedLinkLog } from '@/core/telemetry/received-links';
import { useScreenViews } from '@/core/telemetry/screens';
import { useSharedProperties } from '@/core/telemetry/useSharedProperties';
import { navigationTheme } from '@/core/theme/navigationTheme';
import { useForgetUser } from '@/features/forget-user';
import { GoalMilestoneHost, showGoalMilestone } from '@/features/goals/milestone';
import { showCaughtUp } from '@/features/spends/caught-up';

// Crash reports from launch, before the first render (owner, 2026-12-10).
startCrashReporting();

const SHEET = { presentation: 'transparentModal', animation: 'none' } as const;

const OUTBOX_OPTIONS: OutboxOptions = {
  onStuck: reportSyncStuck,
  onCaughtUp: showCaughtUp,
  onMilestone: showGoalMilestone,
};

// A flow opened from a link still has the tabs underneath, so it presents as a modal and Close
// returns to Home.
export const unstable_settings = { anchor: '(tabs)' };

function AppNavigator() {
  const { scheme } = useTheme();
  useForgetUser();
  useLeaveWhenSignedOut();
  useSharedProperties();
  useScreenViews();
  useNotificationTaps();
  usePushToken();
  return (
    <NavigationThemeProvider value={navigationTheme(scheme)}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        {/* Full-screen flows sit above the tabs, so the tab bar is hidden (Plan §4). */}
        {/* P-Intro and P-Welcome, where a signed-out launch replaces Home: a card, never a modal. */}
        <Stack.Screen name="(onboarding)" />
        <Stack.Screen name="(flows)" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="(auth)" options={{ presentation: 'fullScreenModal' }} />
        {/* Rewards sheets (screens.md §8) open over the screen that called them; BottomSheet animates. */}
        <Stack.Screen name="rewards/freeze" options={SHEET} />
        <Stack.Screen name="rewards/streak" options={SHEET} />
        <Stack.Screen name="rewards/badge/[code]" options={SHEET} />
        {/* Sheets and the voice modal (screens.md §5). */}
        <Stack.Screen name="add" options={SHEET} />
        <Stack.Screen name="entry/new" options={{ presentation: 'formSheet' }} />
        <Stack.Screen name="entry/[id]" options={{ presentation: 'formSheet' }} />
        <Stack.Screen name="balance" options={{ presentation: 'formSheet' }} />
        <Stack.Screen name="cycles" options={{ presentation: 'formSheet' }} />
        <Stack.Screen name="voice" options={{ presentation: 'fullScreenModal' }} />
      </Stack>
      <AppToastHost />
      <GoalMilestoneHost />
    </NavigationThemeProvider>
  );
}

export default function RootLayout() {
  const { t } = useTranslation(SHELL);
  useReceivedLinkLog();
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
              {/* P-SystemGate stands in for every route while it applies (PRD §12.1). */}
              <SystemGateBoundary>
                <LoadingLabel value={t('common.loading')}>
                  <ScreenInFront value={useIsFocused}>
                    <ReturnFocus>
                      <AppNavigator />
                    </ReturnFocus>
                  </ScreenInFront>
                </LoadingLabel>
              </SystemGateBoundary>
            </OutboxProvider>
          </TelemetryProvider>
        </ConfigProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}
