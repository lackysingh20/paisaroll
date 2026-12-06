import { Stack } from 'expo-router';

import { AuthFlowProvider } from '@/core/auth/AuthFlow';
import '@/core/auth/strings';

/** Sign-in: phone → code → consents (new users) → name. Full-screen, no tab bar. */
export default function AuthLayout() {
  return (
    <AuthFlowProvider>
      <Stack
        screenOptions={{
          title: '',
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
        }}
      />
    </AuthFlowProvider>
  );
}
