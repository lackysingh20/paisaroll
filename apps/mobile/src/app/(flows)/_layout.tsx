import { Stack } from 'expo-router';

/** Full-screen flows: quiz, reveal, monthly read, check-in. No tab bar. WS7 builds the screens. */
export default function FlowsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
