import '@/core/strings';

import { ThemeProvider, useTheme } from '@paisaroll/ui';
import { Stack, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { navigationTheme } from '@/core/theme/navigationTheme';

function AppNavigator() {
  const { scheme } = useTheme();
  return (
    <NavigationThemeProvider value={navigationTheme(scheme)}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        {/* Full-screen flows sit above the tabs, so the tab bar is hidden (Plan §4). */}
        <Stack.Screen name="(flows)" options={{ presentation: 'fullScreenModal' }} />
      </Stack>
    </NavigationThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AppNavigator />
    </ThemeProvider>
  );
}
