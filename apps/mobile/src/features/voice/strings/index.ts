import { registerStrings } from '@/core/i18n';

import { voiceEn } from './en';

export const VOICE = 'voice';

registerStrings(VOICE, { en: voiceEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    voice: typeof voiceEn;
  }
}
