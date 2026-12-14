import { registerStrings } from '@/core/i18n';

import { revealEn } from './en';

export const REVEAL = 'reveal';

registerStrings(REVEAL, { en: revealEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    reveal: typeof revealEn;
  }
}
