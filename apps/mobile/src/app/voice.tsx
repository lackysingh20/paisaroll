import { useLocalSearchParams } from 'expo-router';

import { VoiceTextScreen } from '@/features/voice/VoiceTextScreen';

export default function Voice() {
  const { text } = useLocalSearchParams<{ text?: string }>();
  return <VoiceTextScreen initialText={text ?? ''} />;
}
