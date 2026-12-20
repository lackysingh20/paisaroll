import { Stack } from 'expo-router';

/**
 * Where a signed-out launch lands: P-Intro and P-Welcome (the launch gate in `(tabs)/index.tsx`
 * replaces Home with one of them). The root stack shows this group as a card, so it can be the
 * first screen without native stack's "first screen is a modal" warning (WS7 request 2).
 */
export default function OnboardingLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
