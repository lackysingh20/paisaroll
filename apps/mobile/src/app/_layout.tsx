import '@/core/strings';

import { ThemeProvider, useTheme } from '@paisaroll/ui';
import { Stack, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { captureInstallReferrer } from '@/core/auth/referral';
import { ConfigProvider } from '@/core/config';
import { OutboxProvider } from '@/core/outbox';
import { applyStoredPrefs } from '@/core/prefs';
import { SessionProvider } from '@/core/session/SessionProvider';
import { useLeaveWhenSignedOut } from '@/core/session/useLeaveWhenSignedOut';
import { navigationTheme } from '@/core/theme/navigationTheme';

// A flow opened from a link still has the tabs underneath, so it presents as a modal and Close
// returns to Home.
export const unstable_settings = { anchor: '(tabs)' };

function AppNavigator() {
  const { scheme } = useTheme();
  useLeaveWhenSignedOut();
  return (
    <NavigationThemeProvider value={navigationTheme(scheme)}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        {/* Full-screen flows sit above the tabs, so the tab bar is hidden (Plan §4). */}
        <Stack.Screen name="(flows)" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="(auth)" options={{ presentation: 'fullScreenModal' }} />
      </Stack>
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
          <OutboxProvider>
            <AppNavigator />
          </OutboxProvider>
        </ConfigProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}
